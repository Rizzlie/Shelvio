import { useTestDatabase } from '@shelvio/api/db/testing';
import { Collection, Item, OrganisationList, Shelf } from '@shelvio/shared/contracts';
import { signedIn } from '../../testing/signed-in';
import { TestApp, startTestApp, testConfig } from '../../testing/test-app';

const APP_ORIGIN = 'https://app.shelvio.test';

describe('shelves and tags over HTTP', () => {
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

  async function collectionOf(cookie: string): Promise<Collection> {
    return Collection.parse(
      await (await call(cookie, 'POST', '/collections', { name: 'Dom' })).json(),
    );
  }

  describe.each([
    { kind: 'shelves', nameTaken: 'shelf.nameTaken' },
    { kind: 'tags', nameTaken: 'tag.nameTaken' },
  ])('/$kind', ({ kind, nameTaken }) => {
    it('creates, lists with counts, renames and deletes', async () => {
      const { cookie } = await signedIn(database.db, `crud-${kind}`);
      const dom = await collectionOf(cookie);

      const created = await call(cookie, 'POST', `/collections/${dom.id}/${kind}`, {
        name: ' Salon ',
      });
      expect(created.status).toBe(201);
      const salon = Shelf.parse(await created.json());
      expect(salon.name).toBe('Salon');

      const renamed = await call(cookie, 'PATCH', `/${kind}/${salon.id}`, { name: 'Sypialnia' });
      expect(renamed.status).toBe(200);
      expect(await renamed.json()).toEqual({ id: salon.id, name: 'Sypialnia' });

      const listed = await call(cookie, 'GET', `/collections/${dom.id}/${kind}`);
      expect(listed.status).toBe(200);
      expect(OrganisationList.parse(await listed.json())).toEqual([
        { id: salon.id, name: 'Sypialnia', itemCount: 0 },
      ]);

      expect((await call(cookie, 'DELETE', `/${kind}/${salon.id}`)).status).toBe(204);
      expect(await (await call(cookie, 'GET', `/collections/${dom.id}/${kind}`)).json()).toEqual(
        [],
      );
    });

    it(`refuses a taken name with 409 ${nameTaken}`, async () => {
      const { cookie } = await signedIn(database.db, `taken-${kind}`);
      const dom = await collectionOf(cookie);
      await call(cookie, 'POST', `/collections/${dom.id}/${kind}`, { name: 'Salon' });

      const response = await call(cookie, 'POST', `/collections/${dom.id}/${kind}`, {
        name: 'salon',
      });

      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({ code: nameTaken, params: { field: 'name' } });
    });

    it('refuses a name over 50 characters with 400 request.invalid', async () => {
      const { cookie } = await signedIn(database.db, `long-${kind}`);
      const dom = await collectionOf(cookie);

      const response = await call(cookie, 'POST', `/collections/${dom.id}/${kind}`, {
        name: 'x'.repeat(51),
      });

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ code: 'request.invalid' });
    });

    it("is 404 for someone else's collection and entries", async () => {
      const { cookie } = await signedIn(database.db, `owner-${kind}`);
      const { cookie: stranger } = await signedIn(database.db, `stranger-${kind}`);
      const dom = await collectionOf(cookie);
      const salon = Shelf.parse(
        await (
          await call(cookie, 'POST', `/collections/${dom.id}/${kind}`, { name: 'Salon' })
        ).json(),
      );

      for (const response of [
        await call(stranger, 'GET', `/collections/${dom.id}/${kind}`),
        await call(stranger, 'PATCH', `/${kind}/${salon.id}`, { name: 'Hol' }),
        await call(stranger, 'DELETE', `/${kind}/${salon.id}`),
      ]) {
        expect(response.status).toBe(404);
        expect(await response.json()).toMatchObject({ code: 'common.notFound' });
      }
    });

    it('answers 401 auth.unauthenticated without a session', async () => {
      const response = await call(
        '',
        'GET',
        `/collections/0193a0a0-0000-7000-8000-000000000000/${kind}`,
      );

      expect(response.status).toBe(401);
    });
  });
  it("puts an item on a shelf with tags, and refuses another collection's with 400 organisation.otherCollection", async () => {
    const { cookie } = await signedIn(database.db, 'item-organisation');
    const dom = await collectionOf(cookie);
    const other = await collectionOf(cookie);
    const post = async (path: string, body: unknown) =>
      Shelf.parse(await (await call(cookie, 'POST', path, body)).json());
    const salon = await post(`/collections/${dom.id}/shelves`, { name: 'Salon' });
    const gift = await post(`/collections/${dom.id}/tags`, { name: 'prezent' });
    const foreign = await post(`/collections/${other.id}/tags`, { name: 'prezent' });
    const book = { itemType: 'book', title: 'Solaris', ownershipStatus: 'owned', book: {} };

    const created = await call(cookie, 'POST', `/collections/${dom.id}/items`, {
      ...book,
      shelfId: salon.id,
      tagIds: [gift.id],
    });
    expect(created.status).toBe(201);
    expect(Item.parse(await created.json())).toMatchObject({ shelf: salon, tags: [gift] });
    expect(await (await call(cookie, 'GET', `/collections/${dom.id}/shelves`)).json()).toEqual([
      { ...salon, itemCount: 1 },
    ]);

    const item = Item.parse(
      await (
        await call(cookie, 'GET', `/collections/${dom.id}/items`)
      )
        .json()
        .then(async ({ items }: { items: { id: string }[] }) =>
          (await call(cookie, 'GET', `/items/${items[0].id}`)).json(),
        ),
    );
    expect((await call(cookie, 'DELETE', `/shelves/${salon.id}`)).status).toBe(204);
    expect(await (await call(cookie, 'GET', `/items/${item.id}`)).json()).toMatchObject({
      shelf: null,
      tags: [gift],
    });

    const refused = await call(cookie, 'POST', `/collections/${dom.id}/items`, {
      ...book,
      tagIds: [foreign.id],
    });
    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({
      code: 'organisation.otherCollection',
      params: { field: 'tagIds', tagId: foreign.id },
    });
  });
});
