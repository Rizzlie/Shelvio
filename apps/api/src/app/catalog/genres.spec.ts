import { useTestDatabase } from '@shelvio/api/db/testing';
import { Collection, Genre, Item } from '@shelvio/shared/contracts';
import * as z from 'zod';
import { signedIn } from '../../testing/signed-in';
import { TestApp, startTestApp, testConfig } from '../../testing/test-app';

const APP_ORIGIN = 'https://app.shelvio.test';
const Genres = z.array(Genre);

describe('genres over HTTP', () => {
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

  const genresOf = async (cookie: string, itemType: string) =>
    Genres.parse(await (await call(cookie, 'GET', `/genres?itemType=${itemType}`)).json());

  it("lists a type's genres in order and classifies an item with them", async () => {
    const { cookie } = await signedIn(database.db, 'ala');
    const dom = Collection.parse(
      await (await call(cookie, 'POST', '/collections', { name: 'Dom' })).json(),
    );

    const response = await call(cookie, 'GET', '/genres?itemType=vinyl');
    expect(response.status).toBe(200);
    const vinyl = Genres.parse(await response.json());
    expect(vinyl).toHaveLength(20);
    const [rock, , , , jazz] = vinyl;
    expect(jazz).toEqual({ id: expect.any(String), slug: 'jazz', name: 'Jazz' });

    const created = await call(cookie, 'POST', `/collections/${dom.id}/items`, {
      itemType: 'vinyl',
      title: 'Astigmatic',
      ownershipStatus: 'owned',
      vinyl: {},
      genreIds: [jazz.id, rock.id],
    });
    expect(created.status).toBe(201);
    expect(Item.parse(await created.json()).genres).toEqual([rock, jazz]);
  });

  it("refuses another type's genre with 400 item.genreWrongType", async () => {
    const { cookie } = await signedIn(database.db, 'wrong-type');
    const dom = Collection.parse(
      await (await call(cookie, 'POST', '/collections', { name: 'Dom' })).json(),
    );
    const [rock] = await genresOf(cookie, 'vinyl');

    const response = await call(cookie, 'POST', `/collections/${dom.id}/items`, {
      itemType: 'book',
      title: 'Solaris',
      ownershipStatus: 'owned',
      book: {},
      genreIds: [rock.id],
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: 'item.genreWrongType',
      params: { field: 'genreIds', genreId: rock.id },
    });
  });

  it.each(['', '?itemType=cd'])('refuses %j with 400 request.invalid', async (query) => {
    const { cookie } = await signedIn(database.db, `bad-query-${query.length}`);

    const response = await call(cookie, 'GET', `/genres${query}`);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'request.invalid' });
  });

  it('answers 401 auth.unauthenticated without a session', async () => {
    const response = await call('', 'GET', '/genres?itemType=book');

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ code: 'auth.unauthenticated' });
  });
});
