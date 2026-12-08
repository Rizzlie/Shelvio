import { useTestDatabase } from '@shelvio/api/db/testing';
import { InMemoryFileStorage } from '@shelvio/api/media/domain/testing';
import {
  Collection,
  Item,
  PHOTO_LIMITS,
  Picture,
  PROBLEM_CONTENT_TYPE,
  UploadedPhoto,
} from '@shelvio/shared/contracts';
import sharp from 'sharp';
import { signedIn } from '../../testing/signed-in';
import { TestApp, startTestApp, testConfig } from '../../testing/test-app';
import { FILE_STORAGE } from './media.wiring';

const APP_ORIGIN = 'https://app.shelvio.test';
const IMAGE_BASE_URL = 'https://img.shelvio.test';

describe('photos over HTTP', () => {
  const database = useTestDatabase();
  const storage = new InMemoryFileStorage();
  let api: TestApp;

  beforeAll(async () => {
    api = await startTestApp(
      testConfig({ DATABASE_URL: database.url, APP_ORIGIN, IMAGE_BASE_URL }),
      {
        providers: [{ provide: FILE_STORAGE, useValue: storage }],
      },
    );
  });

  afterAll(async () => {
    await api?.app.close();
  });

  const url = (path: string) => `${api.baseUrl}/api${path}`;

  /** A JSON request as the person behind `cookie`, from the web app's origin. */
  const call = (cookie: string, method: string, path: string, body?: unknown) =>
    fetch(url(path), {
      method,
      headers: {
        cookie,
        origin: APP_ORIGIN,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  /** `bytes` uploaded as the photo in a multipart body, as the web app's form does. */
  function uploadBytes(cookie: string, bytes: Uint8Array, field = 'file') {
    const form = new FormData();
    form.append(field, new Blob([Buffer.from(bytes)], { type: 'image/jpeg' }), 'okladka.jpg');
    return fetch(url('/images/photos'), {
      method: 'POST',
      headers: { cookie, origin: APP_ORIGIN },
      body: form,
    });
  }

  const jpeg = () =>
    sharp({ create: { width: 900, height: 600, channels: 3, background: '#2d5b8a' } })
      .jpeg()
      .toBuffer();

  async function upload(cookie: string): Promise<UploadedPhoto> {
    const response = await uploadBytes(cookie, await jpeg());
    expect(response.status).toBe(201);
    return UploadedPhoto.parse(await response.json());
  }

  async function problem(response: Response) {
    expect(response.headers.get('content-type')).toContain(PROBLEM_CONTENT_TYPE);
    const { status, code, params } = (await response.json()) as {
      status: number;
      code: string;
      params: Record<string, unknown>;
    };
    return { status, code, params };
  }

  it('uploads a photo as public URLs under IMAGE_BASE_URL', async () => {
    const { cookie } = await signedIn(database.db, 'ala');

    const photo = await upload(cookie);

    expect(photo).toMatchObject({ width: 900, height: 600 });
    for (const pictureUrl of [photo.thumbUrl, photo.largeUrl]) {
      expect(pictureUrl.startsWith(`${IMAGE_BASE_URL}/`)).toBe(true);
      expect(storage.objects.has(pictureUrl.slice(IMAGE_BASE_URL.length + 1))).toBe(true);
    }
  });

  it('links the photo on create, replaces it with PUT and removes it with DELETE', async () => {
    const { cookie } = await signedIn(database.db, 'basia');
    const dom = Collection.parse(
      await (await call(cookie, 'POST', '/collections', { name: 'Dom' })).json(),
    );
    const first = await upload(cookie);
    const second = await upload(cookie);
    const created = await call(cookie, 'POST', `/collections/${dom.id}/items`, {
      itemType: 'book',
      title: 'Bieguni',
      ownershipStatus: 'owned',
      book: {},
      photoImageId: first.imageId,
    });
    expect(created.status).toBe(201);
    const item = Item.parse(await created.json());
    expect(item).toMatchObject({ cover: null, photo: Picture.parse(first) });

    const replaced = await call(cookie, 'PUT', `/items/${item.id}/photo`, {
      imageId: second.imageId,
    });
    expect(replaced.status).toBe(200);
    expect(Item.parse(await replaced.json()).photo).toEqual(Picture.parse(second));

    const removed = await call(cookie, 'DELETE', `/items/${item.id}/photo`);
    expect(removed.status).toBe(200);
    expect(Item.parse(await removed.json()).photo).toBeNull();
  });

  it("answers 400 image.notLinkable for someone else's photo", async () => {
    const { cookie } = await signedIn(database.db, 'celina');
    const { cookie: otherCookie } = await signedIn(database.db, 'darek');
    const dom = Collection.parse(
      await (await call(cookie, 'POST', '/collections', { name: 'Dom' })).json(),
    );
    const theirs = await upload(otherCookie);

    const created = await call(cookie, 'POST', `/collections/${dom.id}/items`, {
      itemType: 'vinyl',
      title: 'Astigmatic',
      ownershipStatus: 'owned',
      vinyl: {},
      photoImageId: theirs.imageId,
    });

    expect(await problem(created)).toEqual({
      status: 400,
      code: 'image.notLinkable',
      params: { imageId: theirs.imageId },
    });
  });

  it('answers 413 image.tooLarge for a body over 10 MB, declared or streamed', async () => {
    const { cookie } = await signedIn(database.db, 'ewa');
    const tooBig = new Uint8Array(PHOTO_LIMITS.maxBytes + 1024);
    tooBig.set([0xff, 0xd8, 0xff]);

    const declared = await uploadBytes(cookie, tooBig);

    expect(await problem(declared)).toEqual({
      status: 413,
      code: 'image.tooLarge',
      params: { maxBytes: PHOTO_LIMITS.maxBytes },
    });

    // Without a Content-Length, the parser stops at the limit instead.
    const form = new Response(
      (() => {
        const data = new FormData();
        data.append('file', new Blob([tooBig], { type: 'image/jpeg' }), 'duze.jpg');
        return data;
      })(),
    );
    const streamed = await fetch(url('/images/photos'), {
      method: 'POST',
      headers: {
        cookie,
        origin: APP_ORIGIN,
        'content-type': form.headers.get('content-type') ?? '',
      },
      body: form.body,
      duplex: 'half',
    } as RequestInit);

    expect(await problem(streamed)).toEqual({
      status: 413,
      code: 'image.tooLarge',
      params: { maxBytes: PHOTO_LIMITS.maxBytes },
    });
  });

  it('answers 400 image.unsupportedType for a file that is no image', async () => {
    const { cookie } = await signedIn(database.db, 'fela');

    const response = await uploadBytes(cookie, new TextEncoder().encode('just text'));

    expect(await problem(response)).toEqual({
      status: 400,
      code: 'image.unsupportedType',
      params: {},
    });
  });

  it('answers 400 when the body has no photo, and 401 without a session', async () => {
    const { cookie } = await signedIn(database.db, 'gabi');

    const empty = await fetch(url('/images/photos'), {
      method: 'POST',
      headers: { cookie, origin: APP_ORIGIN },
      body: new FormData(),
    });
    const anonymous = await uploadBytes('', await jpeg());

    expect(await problem(empty)).toMatchObject({ status: 400 });
    expect(await problem(anonymous)).toMatchObject({ status: 401, code: 'auth.unauthenticated' });
  });
});
