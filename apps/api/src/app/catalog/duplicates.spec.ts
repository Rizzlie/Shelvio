import { useTestDatabase } from '@shelvio/api/db/testing';
import { Collection, Duplicate, Item } from '@shelvio/shared/contracts';
import * as z from 'zod';
import { signedIn } from '../../testing/signed-in';
import { TestApp, startTestApp, testConfig } from '../../testing/test-app';

const APP_ORIGIN = 'https://app.shelvio.test';
const Duplicates = z.array(Duplicate);

describe('duplicates over HTTP', () => {
  const database = useTestDatabase();
  let api: TestApp;

  beforeAll(async () => {
    api = await startTestApp(testConfig({ DATABASE_URL: database.url, APP_ORIGIN }));
  });

  afterAll(async () => {
    await api?.app.close();
  });

  /** A request as the person behind `cookie`, from the web app's origin. */
  const call = (cookie: string, method: string, path: string, body?: unknown) =>
    fetch(`${api.baseUrl}/api${path}`, {
      method,
      headers: {
        cookie,
        origin: APP_ORIGIN,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  /** Adds an item to a new collection "Dom" of the person behind `cookie`. */
  async function add(cookie: string, item: object) {
    const dom = Collection.parse(
      await (await call(cookie, 'POST', '/collections', { name: 'Dom' })).json(),
    );
    const created = await call(cookie, 'POST', `/collections/${dom.id}/items`, item);
    expect(created.status).toBe(201);
    return { dom, item: Item.parse(await created.json()) };
  }

  it('answers the items of an ISBN, without the one excluded', async () => {
    const { cookie } = await signedIn(database.db, 'ala');
    const { dom, item } = await add(cookie, {
      itemType: 'book',
      title: 'Księgi Jakubowe',
      ownershipStatus: 'wanted',
      book: { isbn: '978-83-08-04918-1' },
    });

    const response = await call(cookie, 'GET', '/duplicates?isbn13=9788308049181');
    expect(response.status).toBe(200);
    expect(Duplicates.parse(await response.json())).toEqual([
      {
        itemId: item.id,
        title: 'Księgi Jakubowe',
        collection: { id: dom.id, name: 'Dom' },
        ownershipStatus: 'wanted',
      },
    ]);

    const excluding = await call(
      cookie,
      'GET',
      `/duplicates?isbn13=9788308049181&excludeItemId=${item.id}`,
    );
    expect(await excluding.json()).toEqual([]);
  });

  it('reads a Discogs release ID from the query string', async () => {
    const { cookie } = await signedIn(database.db, 'ola');
    const { item } = await add(cookie, {
      itemType: 'vinyl',
      title: 'Astigmatic',
      ownershipStatus: 'owned',
      vinyl: {},
      fromCandidate: 'discogs:9183326',
    });

    const response = await call(cookie, 'GET', '/duplicates?discogsReleaseId=9183326');

    expect(Duplicates.parse(await response.json()).map(({ itemId }) => itemId)).toEqual([item.id]);
  });

  it.each([
    ['no ID', ''],
    ['only an excluded item', '?excludeItemId=0193a0a0-0000-7000-8000-000000000000'],
    ['an ISBN that is not 13 digits', '?isbn13=83-08-04918-4'],
    ['a release ID that is not a number', '?discogsReleaseId=abc'],
    ['a release ID no column holds', '?discogsReleaseId=9999999999'],
    ['a MusicBrainz ID that is not a UUID', '?musicbrainzReleaseId=1'],
  ])('refuses %s with 400 request.invalid', async (name, query) => {
    const { cookie } = await signedIn(database.db, name.replaceAll(' ', '-').toLowerCase());

    const response = await call(cookie, 'GET', `/duplicates${query}`);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'request.invalid' });
  });

  it('answers 401 auth.unauthenticated without a session', async () => {
    const response = await call('', 'GET', '/duplicates?isbn13=9788308049181');

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ code: 'auth.unauthenticated' });
  });
});
