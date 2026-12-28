import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { systemClock } from '@shelvio/api/clock';
import { images, users } from '@shelvio/api/db';
import { useTestDatabase } from '@shelvio/api/db/testing';
import { TooLarge, ValidationFailed } from '@shelvio/api/errors';
import type { Actor } from '@shelvio/api/identity/domain';
import { PHOTO_LIMITS, UploadedPhoto } from '@shelvio/shared/contracts';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { InMemoryFileStorage, InMemoryImageReferences } from '../testing';
import { COVER_DOWNLOAD } from './cover-download';
import { Media } from './media';

const IMAGE_BASE_URL = 'https://img.example.test/';

/** A solid-colour picture encoded as `format`, made by sharp itself. */
function picture(width: number, height: number, format: 'jpeg' | 'png' | 'webp' = 'jpeg') {
  return sharp({ create: { width, height, channels: 3, background: '#b0413e' } }).toFormat(format);
}

describe('Media', () => {
  const database = useTestDatabase();
  let storage: InMemoryFileStorage;
  let media: Media;
  /** Where covers may come from in this test. */
  let coverOrigins: string[];

  beforeEach(() => {
    storage = new InMemoryFileStorage();
    coverOrigins = [];
    media = new Media({
      db: database.db,
      storage,
      clock: systemClock,
      imageReferences: new InMemoryImageReferences(),
      isCoverUrl: (url) => coverOrigins.includes(new URL(url).origin),
      imageBaseUrl: IMAGE_BASE_URL,
    });
  });

  let people = 0;
  /** A person with an account; Identity owns users, so the test writes the row itself. */
  async function person(): Promise<Actor> {
    const name = `person-${++people}`;
    const [row] = await database.db
      .insert(users)
      .values({ googleSub: `sub-${name}`, email: `${name}@example.test`, name })
      .returning({ id: users.id });
    return { userId: row.id };
  }

  /** The stored object behind a picture URL. */
  function stored(url: string) {
    const object = storage.objects.get(url.slice(IMAGE_BASE_URL.length));
    if (!object) throw new Error(`Nothing stored for ${url}`);
    return object;
  }

  async function failure(operation: Promise<unknown>): Promise<unknown> {
    return operation.then(
      () => undefined,
      (error: unknown) => error,
    );
  }

  describe('uploadPhoto', () => {
    it('stores a thumb of 480 px and a large variant of 1200 px on the longer side, as WebP', async () => {
      const actor = await person();
      const bytes = await picture(3000, 2000, 'png').toBuffer();

      const photo = UploadedPhoto.parse(await media.uploadPhoto(actor, bytes));

      expect(photo).toMatchObject({ width: 1200, height: 800 });
      for (const [url, width, height] of [
        [photo.thumbUrl, 480, 320],
        [photo.largeUrl, 1200, 800],
      ] as const) {
        const object = stored(url);
        expect(object.contentType).toBe('image/webp');
        expect(await sharp(object.bytes).metadata()).toMatchObject({
          format: 'webp',
          width,
          height,
        });
      }
      const [row] = await database.db.select().from(images).where(eq(images.id, photo.imageId));
      expect(row).toMatchObject({
        kind: 'photo',
        thumbWidth: 480,
        thumbHeight: 320,
        largeWidth: 1200,
        largeHeight: 800,
        createdByUserId: actor.userId,
      });
    });

    it.each(['jpeg', 'png', 'webp'] as const)(
      'accepts %s and never enlarges a small one',
      async (format) => {
        const actor = await person();

        const photo = await media.uploadPhoto(actor, await picture(300, 200, format).toBuffer());

        expect(photo).toMatchObject({ width: 300, height: 200 });
        expect(await sharp(stored(photo.thumbUrl).bytes).metadata()).toMatchObject({
          width: 300,
          height: 200,
        });
      },
    );

    it('applies the EXIF orientation and strips every metadata', async () => {
      const actor = await person();
      // Landscape pixels that a camera held upright marked as "rotate 90° clockwise".
      const bytes = await picture(400, 200)
        .withExif({ IFD0: { Make: 'Shelvio Camera', Model: 'Test' } })
        .withMetadata({ orientation: 6 })
        .toBuffer();
      expect(await sharp(bytes).metadata()).toMatchObject({
        orientation: 6,
        exif: expect.anything(),
      });

      const photo = await media.uploadPhoto(actor, bytes);

      expect(photo).toMatchObject({ width: 200, height: 400 });
      for (const url of [photo.thumbUrl, photo.largeUrl]) {
        const metadata = await sharp(stored(url).bytes).metadata();
        expect(metadata).toMatchObject({ width: 200, height: 400 });
        expect(metadata.orientation).toBeUndefined();
        expect(metadata.exif).toBeUndefined();
        expect(metadata.icc).toBeUndefined();
        expect(metadata.xmp).toBeUndefined();
      }
    });

    it('keys each variant with a fresh random value of at least 128 bits', async () => {
      const actor = await person();
      const bytes = await picture(300, 200).toBuffer();

      const photos = [await media.uploadPhoto(actor, bytes), await media.uploadPhoto(actor, bytes)];

      const keys = photos.flatMap(({ thumbUrl, largeUrl }) =>
        [thumbUrl, largeUrl].map((url) => url.slice(IMAGE_BASE_URL.length)),
      );
      expect(new Set(keys).size).toBe(4);
      for (const key of keys) expect(key).toMatch(/^[A-Za-z0-9_-]{22}\.webp$/);
      expect([...storage.objects.keys()].sort()).toEqual([...keys].sort());
    });

    it('refuses a file over 10 MB before looking at it', async () => {
      const actor = await person();

      const error = await failure(
        media.uploadPhoto(actor, new Uint8Array(PHOTO_LIMITS.maxBytes + 1)),
      );

      expect(error).toEqual(new TooLarge('image.tooLarge', { maxBytes: PHOTO_LIMITS.maxBytes }));
      expect(storage.objects.size).toBe(0);
    });

    it.each([
      ['a GIF', Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;', 'latin1')],
      ['text', Buffer.from('not a picture at all')],
      ['a broken JPEG', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46])],
    ])('refuses %s as an unsupported type', async (_, bytes) => {
      const actor = await person();

      const error = await failure(media.uploadPhoto(actor, bytes));

      expect(error).toEqual(new ValidationFailed('image.unsupportedType'));
      expect(storage.objects.size).toBe(0);
    });

    it('refuses an image over 40 megapixels', async () => {
      const actor = await person();
      const bytes = await picture(8000, 5001, 'png').toBuffer();

      const error = await failure(media.uploadPhoto(actor, bytes));

      expect(error).toEqual(
        new ValidationFailed('image.tooManyPixels', { maxPixels: PHOTO_LIMITS.maxPixels }),
      );
      expect(storage.objects.size).toBe(0);
    });
  });

  describe('storeCoverFromUrl', () => {
    const cleanups: (() => unknown)[] = [];
    afterEach(async () => {
      vi.restoreAllMocks();
      for (const cleanup of cleanups.splice(0)) await cleanup();
    });

    /** A server on loopback answering with `listener`; its origin and the paths asked for. */
    async function serve(listener: RequestListener) {
      const asked: (string | undefined)[] = [];
      const server = createServer((request, response) => {
        asked.push(request.url);
        listener(request, response);
      }).listen(0, '127.0.0.1');
      await once(server, 'listening');
      cleanups.push(() => {
        server.closeAllConnections();
        server.close();
      });
      return { origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, asked };
    }

    const redirectTo =
      (location: string): RequestListener =>
      (_, response) =>
        response.writeHead(302, { location }).end();

    const refused = async (url: string) => {
      expect(await failure(media.storeCoverFromUrl(url))).toBeInstanceOf(Error);
      expect(storage.objects.size).toBe(0);
    };

    it('stores both variants as a cover nobody uploaded, without metadata', async () => {
      const bytes = await picture(1000, 1500)
        .withExif({ IFD0: { Make: 'Shelvio Scanner' } })
        .toBuffer();
      const { origin } = await serve((_, response) => response.end(bytes));
      coverOrigins = [origin];

      const id = await media.storeCoverFromUrl(`${origin}/cover.jpg`);

      const [row] = await database.db.select().from(images).where(eq(images.id, id));
      expect(row).toMatchObject({ kind: 'cover', createdByUserId: null });
      const cover = (await media.pictures([id])).get(id);
      if (!cover) throw new Error('No picture for the cover');
      expect(cover).toMatchObject({ width: 800, height: 1200 });
      for (const [url, height] of [
        [cover.thumbUrl, 480],
        [cover.largeUrl, 1200],
      ] as const) {
        const metadata = await sharp(stored(url).bytes).metadata();
        expect(metadata).toMatchObject({ format: 'webp', height });
        expect(metadata.exif).toBeUndefined();
      }
    });

    it("can't be linked as anyone's photo", async () => {
      const bytes = await picture(300, 200).toBuffer();
      const { origin } = await serve((_, response) => response.end(bytes));
      coverOrigins = [origin];
      const imageId = await media.storeCoverFromUrl(origin);

      expect(await failure(media.assertOwnPhoto(await person(), imageId))).toEqual(
        new ValidationFailed('image.notLinkable', { imageId }),
      );
    });

    it('follows a redirect to another allowed origin', async () => {
      const bytes = await picture(300, 200).toBuffer();
      const archive = await serve((_, response) => response.end(bytes));
      const { origin } = await serve(redirectTo(`${archive.origin}/stored.jpg`));
      coverOrigins = [origin, archive.origin];

      await media.storeCoverFromUrl(origin);

      expect(archive.asked).toEqual(['/stored.jpg']);
      expect(storage.objects.size).toBe(2);
    });

    it('never asks an origin that is not allowed, directly or by a redirect', async () => {
      const internal = await serve((_, response) => response.end('secret'));
      const { origin } = await serve(redirectTo(internal.origin));
      coverOrigins = [origin];

      await refused(internal.origin);
      await refused(origin);

      expect(internal.asked).toEqual([]);
    });

    it('gives up on endless redirects', async () => {
      const { origin, asked } = await serve(redirectTo('/again'));
      coverOrigins = [origin];

      await refused(origin);

      expect(asked).toHaveLength(COVER_DOWNLOAD.maxRedirects + 1);
    });

    it('stops reading a file over 10 MB whose length is not declared', async () => {
      const chunk = Buffer.alloc(1024 * 1024);
      let sent = 0;
      let closed: Promise<unknown> | undefined;
      const { origin } = await serve((_, response) => {
        closed = once(response, 'close');
        const send = () => {
          while (!response.destroyed && response.write(chunk)) sent++;
        };
        response.on('drain', send);
        send();
      });
      coverOrigins = [origin];

      await refused(origin);

      await closed;
      expect(sent).toBeLessThan(100);
    });

    it.each<[string, RequestListener]>([
      ['a missing cover', (_, response) => response.writeHead(404).end()],
      ['a page instead of a picture', (_, response) => response.end('<html></html>')],
    ])('refuses %s', async (_, listener) => {
      const { origin } = await serve(listener);
      coverOrigins = [origin];

      await refused(origin);
    });

    it('gives up after 10 seconds without trying again', async () => {
      vi.useFakeTimers();
      cleanups.push(() => vi.useRealTimers());
      coverOrigins = ['https://covers.example.test'];
      const fetched = vi
        .spyOn(globalThis, 'fetch')
        .mockImplementation(() => new Promise<Response>(() => undefined));
      let outcome: unknown;
      void failure(media.storeCoverFromUrl('https://covers.example.test/never.jpg')).then(
        (error) => (outcome = error),
      );

      await vi.advanceTimersByTimeAsync(9_999);
      expect(outcome).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1);

      expect(outcome).toMatchObject({ name: 'TimedOut' });
      expect(fetched).toHaveBeenCalledTimes(1);
    });
  });

  describe('assertOwnPhoto', () => {
    it("accepts the actor's own photo and refuses anyone else's or an unknown one", async () => {
      const actor = await person();
      const other = await person();
      const bytes = await picture(300, 200).toBuffer();
      const own = await media.uploadPhoto(actor, bytes);
      const theirs = await media.uploadPhoto(other, bytes);

      await media.assertOwnPhoto(actor, own.imageId);
      for (const imageId of [theirs.imageId, randomUUID()]) {
        expect(await failure(media.assertOwnPhoto(actor, imageId))).toEqual(
          new ValidationFailed('image.notLinkable', { imageId }),
        );
      }
    });
  });

  describe('pictures', () => {
    it('reads the pictures of the given images by id, skipping nulls and unknown ids', async () => {
      const actor = await person();
      const photo = await media.uploadPhoto(actor, await picture(300, 200).toBuffer());
      const { imageId, ...expected } = photo;

      const found = await media.pictures([imageId, null, randomUUID(), imageId]);

      expect([...found]).toEqual([[imageId, expected]]);
    });
  });
});
