import { useTestDatabase } from '@shelvio/api/db/testing';
import { Collection, CollectionList } from '@shelvio/shared/contracts';
import { signedIn } from '../../testing/signed-in';
import { TestApp, startTestApp, testConfig } from '../../testing/test-app';

const APP_ORIGIN = 'https://app.shelvio.test';

describe('collections over HTTP', () => {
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

  it('creates, lists, opens, renames and deletes a collection', async () => {
    const { cookie } = await signedIn(database.db, 'ala');

    const created = await call(cookie, 'POST', '/collections', { name: '  Winyle ' });
    expect(created.status).toBe(201);
    const winyle = Collection.parse(await created.json());
    expect(winyle).toEqual({ id: expect.any(String), name: 'Winyle', role: 'owner' });
    await call(cookie, 'POST', '/collections', { name: 'Dom' });

    const list = CollectionList.parse(await (await call(cookie, 'GET', '/collections')).json());
    expect(list.map((c) => c.name)).toEqual(['Dom', 'Winyle']);
    expect(await (await call(cookie, 'GET', `/collections/${winyle.id}`)).json()).toEqual(winyle);

    const renamed = await call(cookie, 'PATCH', `/collections/${winyle.id}`, { name: 'Płyty' });
    expect(renamed.status).toBe(200);
    expect(await renamed.json()).toEqual({ ...winyle, name: 'Płyty' });

    const deleted = await call(cookie, 'DELETE', `/collections/${winyle.id}`);
    expect(deleted.status).toBe(204);
    expect((await call(cookie, 'GET', `/collections/${winyle.id}`)).status).toBe(404);
  });

  it.each([
    ['GET', undefined],
    ['PATCH', { name: 'Moje' }],
    ['DELETE', undefined],
  ])("answers %s on someone else's collection with 404 common.notFound", async (method, body) => {
    const owner = await signedIn(database.db, `owner-${method.toLowerCase()}`);
    const other = await signedIn(database.db, `other-${method.toLowerCase()}`);
    const { id } = Collection.parse(
      await (await call(owner.cookie, 'POST', '/collections', { name: 'Prywatna' })).json(),
    );

    const response = await call(other.cookie, method, `/collections/${id}`, body);

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: 'common.notFound' });
    expect((await call(owner.cookie, 'GET', `/collections/${id}`)).status).toBe(200);
  });

  it('refuses an empty name with 400 request.invalid pointing at the name', async () => {
    const { cookie } = await signedIn(database.db, 'bea');

    const response = await call(cookie, 'POST', '/collections', { name: '   ' });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: 'request.invalid',
      params: { issues: [expect.objectContaining({ path: ['body', 'name'], code: 'too_small' })] },
    });
  });

  it('refuses an id that is not a UUID with 400 request.invalid', async () => {
    const { cookie } = await signedIn(database.db, 'cela');

    const response = await call(cookie, 'GET', '/collections/42');

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'request.invalid' });
  });

  it('answers 401 auth.unauthenticated without a session', async () => {
    const response = await fetch(`${api.baseUrl}/api/collections`);

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ code: 'auth.unauthenticated' });
  });
});
