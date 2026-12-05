import { useTestDatabase } from '@shelvio/api/db/testing';
import {
  Collection,
  CollectionItemsPage,
  Creator,
  type CreateItemRequest,
  Item,
} from '@shelvio/shared/contracts';
import * as z from 'zod';
import { signedIn } from '../../testing/signed-in';
import { TestApp, startTestApp, testConfig } from '../../testing/test-app';

const APP_ORIGIN = 'https://app.shelvio.test';

describe('creators and credits over HTTP', () => {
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

  const book = (credits: CreateItemRequest['credits']): CreateItemRequest => ({
    itemType: 'book',
    title: 'Bieguni',
    ownershipStatus: 'owned',
    book: {},
    credits,
  });

  it('credits a new creator, finds it for someone else and credits it again', async () => {
    const ala = await signedIn(database.db, 'ala');
    const ola = await signedIn(database.db, 'ola');
    const alaDom = await collectionOf(ala.cookie);
    const olaDom = await collectionOf(ola.cookie);

    const created = await call(
      ala.cookie,
      'POST',
      `/collections/${alaDom.id}/items`,
      book([
        { newCreator: { name: 'Olga Tokarczuk', sortName: 'Tokarczuk, Olga' }, role: 'author' },
      ]),
    );
    expect(created.status).toBe(201);
    const tokarczuk = Item.parse(await created.json()).credits[0].creator;

    const found = await call(ola.cookie, 'GET', '/creators?query=tokarczuk%2C%20olga');
    expect(found.status).toBe(200);
    expect(z.array(Creator).parse(await found.json())).toEqual([tokarczuk]);

    const again = Item.parse(
      await (
        await call(
          ola.cookie,
          'POST',
          `/collections/${olaDom.id}/items`,
          book([{ creatorId: tokarczuk.id, role: 'author' }]),
        )
      ).json(),
    );
    expect(again.credits).toEqual([{ creator: tokarczuk, role: 'author', position: 0 }]);
    const list = CollectionItemsPage.parse(
      await (await call(ola.cookie, 'GET', `/collections/${olaDom.id}/items`)).json(),
    );
    expect(list.items).toEqual([expect.objectContaining({ firstCreator: 'Olga Tokarczuk' })]);
  });

  it.each([
    [
      'a role the item type does not credit',
      'item.roleNotAllowed',
      [{ newCreator: { name: 'Ktoś' }, role: 'artist' }],
    ],
    [
      'an unknown creator',
      'common.invalid',
      [{ creatorId: '0193a0a0-0000-7000-8000-000000000000', role: 'author' }],
    ],
  ] as const)('refuses %s with 400 %s', async (_case, code, credits) => {
    const { cookie } = await signedIn(database.db, `refused-${code.toLowerCase()}`);
    const dom = await collectionOf(cookie);

    const response = await call(cookie, 'POST', `/collections/${dom.id}/items`, book([...credits]));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code, params: { field: 'credits' } });
  });

  it('refuses an empty query with 400 request.invalid', async () => {
    const { cookie } = await signedIn(database.db, 'empty-query');

    const response = await call(cookie, 'GET', '/creators?query=%20');

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'request.invalid' });
  });

  it('answers 401 auth.unauthenticated without a session', async () => {
    const response = await call('', 'GET', '/creators?query=lem');

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ code: 'auth.unauthenticated' });
  });
});
