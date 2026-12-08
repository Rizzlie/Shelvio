import { useTestDatabase } from '@shelvio/api/db/testing';
import {
  Collection,
  CollectionItemsPage,
  type CreateItemRequest,
  Item,
} from '@shelvio/shared/contracts';
import { signedIn } from '../../testing/signed-in';
import { TestApp, startTestApp, testConfig } from '../../testing/test-app';

const APP_ORIGIN = 'https://app.shelvio.test';

describe('items over HTTP', () => {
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

  async function collectionOf(cookie: string, name = 'Dom'): Promise<Collection> {
    return Collection.parse(await (await call(cookie, 'POST', '/collections', { name })).json());
  }

  const book: CreateItemRequest = {
    itemType: 'book',
    title: 'Księgi Jakubowe',
    ownershipStatus: 'owned',
    purchasePrice: { amountMinor: 6990, currency: 'PLN' },
    book: { publisher: 'Wydawnictwo Literackie', year: 2014, isbn: '978-83-08-04918-1' },
  };

  it('creates an item, opens it and lists it in its collection', async () => {
    const { cookie } = await signedIn(database.db, 'ala');
    const dom = await collectionOf(cookie);

    const created = await call(cookie, 'POST', `/collections/${dom.id}/items`, book);
    expect(created.status).toBe(201);
    const item = Item.parse(await created.json());
    expect(item).toMatchObject({
      itemType: 'book',
      title: 'Księgi Jakubowe',
      purchase: { price: { amountMinor: 6990, currency: 'PLN' }, date: null },
      collection: { id: dom.id, name: 'Dom', role: 'owner' },
      book: { publisher: 'Wydawnictwo Literackie', year: 2014, isbn13: '9788308049181' },
    });

    expect(await (await call(cookie, 'GET', `/items/${item.id}`)).json()).toEqual(item);
    const list = CollectionItemsPage.parse(
      await (await call(cookie, 'GET', `/collections/${dom.id}/items`)).json(),
    );
    expect(list).toEqual({
      items: [
        {
          id: item.id,
          itemType: 'book',
          title: 'Księgi Jakubowe',
          firstCreator: null,
          cover: null,
          photo: null,
        },
      ],
      nextCursor: null,
    });
  });

  it('edits an item with PUT and deletes it with DELETE', async () => {
    const { cookie } = await signedIn(database.db, 'gosia');
    const dom = await collectionOf(cookie);
    const item = Item.parse(
      await (await call(cookie, 'POST', `/collections/${dom.id}/items`, book)).json(),
    );

    const updated = await call(cookie, 'PUT', `/items/${item.id}`, {
      ...book,
      title: 'Bieguni',
      book: { year: 2007 },
    });
    expect(updated.status).toBe(200);
    expect(Item.parse(await updated.json())).toMatchObject({
      id: item.id,
      title: 'Bieguni',
      book: { publisher: null, year: 2007, isbn13: null },
    });

    const deleted = await call(cookie, 'DELETE', `/items/${item.id}`);
    expect(deleted.status).toBe(204);
    expect((await call(cookie, 'GET', `/items/${item.id}`)).status).toBe(404);
    expect(
      CollectionItemsPage.parse(
        await (await call(cookie, 'GET', `/collections/${dom.id}/items`)).json(),
      ).items,
    ).toEqual([]);
  });

  it('refuses to change the item type with 400 common.invalid', async () => {
    const { cookie } = await signedIn(database.db, 'hela');
    const dom = await collectionOf(cookie);
    const item = Item.parse(
      await (await call(cookie, 'POST', `/collections/${dom.id}/items`, book)).json(),
    );

    const response = await call(cookie, 'PUT', `/items/${item.id}`, {
      itemType: 'vinyl',
      title: 'Bieguni',
      ownershipStatus: 'owned',
      vinyl: {},
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: 'common.invalid',
      params: { field: 'itemType' },
    });
  });

  it('marks a wanted item owned with POST mark-owned, then refuses with 409 item.notWanted', async () => {
    const { cookie } = await signedIn(database.db, 'wanda');
    const dom = await collectionOf(cookie);
    const wanted = Item.parse(
      await (
        await call(cookie, 'POST', `/collections/${dom.id}/items`, {
          ...book,
          ownershipStatus: 'wanted',
          purchasePrice: null,
        })
      ).json(),
    );
    const markOwned = () =>
      call(cookie, 'POST', `/items/${wanted.id}/mark-owned`, {
        purchasePrice: { amountMinor: 5490, currency: 'PLN' },
        purchaseDate: '2026-12-06',
      });

    const marked = await markOwned();
    expect(marked.status).toBe(200);
    expect(Item.parse(await marked.json())).toMatchObject({
      ownershipStatus: 'owned',
      purchase: { price: { amountMinor: 5490, currency: 'PLN' }, date: '2026-12-06' },
    });

    const again = await markOwned();
    expect(again.status).toBe(409);
    expect(await again.json()).toMatchObject({ code: 'item.notWanted' });
  });

  it('moves an item with POST move, then refuses its own collection with 400 item.moveToSameCollection', async () => {
    const { cookie } = await signedIn(database.db, 'marta');
    const dom = await collectionOf(cookie);
    const garden = await collectionOf(cookie, 'Działka');
    const item = Item.parse(
      await (await call(cookie, 'POST', `/collections/${dom.id}/items`, book)).json(),
    );
    const move = () => call(cookie, 'POST', `/items/${item.id}/move`, { collectionId: garden.id });

    const moved = await move();
    expect(moved.status).toBe(200);
    expect(Item.parse(await moved.json())).toMatchObject({
      collection: { id: garden.id, name: 'Działka' },
    });

    const again = await move();
    expect(again.status).toBe(400);
    expect(await again.json()).toMatchObject({ code: 'item.moveToSameCollection' });
  });

  it('never sends who added the item', async () => {
    const { cookie, userId } = await signedIn(database.db, 'bea');
    const dom = await collectionOf(cookie);

    const body = await (await call(cookie, 'POST', `/collections/${dom.id}/items`, book)).text();

    expect(body).not.toMatch(/ByUserId|by_user_id/);
    expect(body).not.toContain(userId);
  });

  it('refuses an invalid ISBN with 400 item.invalidIsbn', async () => {
    const { cookie } = await signedIn(database.db, 'cela');
    const dom = await collectionOf(cookie);

    const response = await call(cookie, 'POST', `/collections/${dom.id}/items`, {
      ...book,
      book: { isbn: '978-83-08-04918-2' },
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: 'item.invalidIsbn',
      params: { field: 'isbn' },
    });
  });

  it('refuses an empty title with 400 request.invalid pointing at the title', async () => {
    const { cookie } = await signedIn(database.db, 'dora');
    const dom = await collectionOf(cookie);

    const response = await call(cookie, 'POST', `/collections/${dom.id}/items`, {
      ...book,
      title: ' ',
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: 'request.invalid',
      params: { issues: [expect.objectContaining({ path: ['body', 'title'] })] },
    });
  });

  it("answers 404 common.notFound for someone else's collection and item", async () => {
    const owner = await signedIn(database.db, 'ewa');
    const other = await signedIn(database.db, 'fela');
    const dom = await collectionOf(owner.cookie);
    const item = Item.parse(
      await (await call(owner.cookie, 'POST', `/collections/${dom.id}/items`, book)).json(),
    );

    for (const [method, path, body] of [
      ['GET', `/items/${item.id}`, undefined],
      ['PUT', `/items/${item.id}`, book],
      ['DELETE', `/items/${item.id}`, undefined],
      ['GET', `/collections/${dom.id}/items`, undefined],
      ['POST', `/collections/${dom.id}/items`, book],
    ] as const) {
      const response = await call(other.cookie, method, path, body);
      expect(response.status, `${method} ${path}`).toBe(404);
      expect(await response.json()).toMatchObject({ code: 'common.notFound' });
    }
  });

  it('answers 401 auth.unauthenticated without a session', async () => {
    const response = await fetch(`${api.baseUrl}/api/items/01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e5f`);

    expect(response.status).toBe(401);
  });
});
