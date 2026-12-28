import { useTestDatabase } from '@shelvio/api/db/testing';
import { COVER_ORIGINS, FAKE_CATALOGUE, fakeSources } from '@shelvio/api/lookup/domain';
import {
  Candidate,
  CandidateCover,
  CandidateSearch,
  Collection,
  Item,
  PROBLEM_CONTENT_TYPE,
} from '@shelvio/shared/contracts';
import { signedIn } from '../../testing/signed-in';
import { TestApp, startTestApp, testConfig } from '../../testing/test-app';
import { ALLOWED_COVER_ORIGINS, METADATA_SOURCES } from './lookup.wiring';

const APP_ORIGIN = 'https://app.shelvio.test';
/** Where the fake sources' covers are. */
const COVERS = 'https://covers.shelvio.test';

describe('lookups over HTTP', () => {
  const database = useTestDatabase();
  let fake: TestApp;
  let real: TestApp;
  let cookie: string;

  beforeAll(async () => {
    const config = { DATABASE_URL: database.url, APP_ORIGIN };
    [fake, real] = await Promise.all([
      startTestApp(testConfig({ ...config, LOOKUP_SOURCES: 'fake' }), {
        providers: [
          { provide: METADATA_SOURCES, useValue: fakeSources({ coverOrigin: COVERS }) },
          { provide: ALLOWED_COVER_ORIGINS, useValue: { ...COVER_ORIGINS, eisbn: [COVERS] } },
        ],
      }),
      startTestApp(testConfig(config)),
    ]);
    ({ cookie } = await signedIn(database.db, 'ala'));
  });

  afterAll(async () => {
    await Promise.all([fake?.app.close(), real?.app.close()]);
  });

  /** A request from the web app's origin, as the signed-in person unless `as` says otherwise. */
  const call = (api: TestApp, method: string, path: string, body?: unknown, as = cookie) =>
    fetch(`${api.baseUrl}/api${path}`, {
      method,
      headers: {
        cookie: as,
        origin: APP_ORIGIN,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  async function problem(response: Response) {
    expect(response.headers.get('content-type')).toContain(PROBLEM_CONTENT_TYPE);
    const { status, code } = (await response.json()) as { status: number; code: string };
    return { status, code };
  }

  it('answers candidates and statuses, then the full candidate behind one', async () => {
    const searched = await call(fake, 'POST', '/lookups/search', {
      itemType: 'book',
      code: FAKE_CATALOGUE.twoPrintingsIsbn,
    });
    expect(searched.status).toBe(200);
    const { candidates, sources } = CandidateSearch.parse(await searched.json());
    expect(candidates.map(({ title }) => title)).toEqual(['Bieguni', 'Bieguni']);
    expect(sources).toEqual([{ source: 'bn', status: 'hit' }]);

    const read = await call(
      fake,
      'GET',
      `/lookups/candidates/${encodeURIComponent(candidates[0].ref)}`,
    );
    expect(read.status).toBe(200);
    expect(Candidate.parse(await read.json())).toMatchObject({
      ref: candidates[0].ref,
      detail: 'full',
    });
  });

  it('answers where the cover of a candidate is, and null for one without', async () => {
    const withCover = await call(fake, 'GET', '/lookups/candidates/bn:b0000006108474/cover');
    expect(withCover.status).toBe(200);
    expect(CandidateCover.parse(await withCover.json())).toEqual({
      url: `${COVERS}/ksiegi-jakubowe.jpg`,
    });

    const without = await call(fake, 'GET', '/lookups/candidates/discogs:2079845/cover');
    expect(without.status).toBe(200);
    expect(CandidateCover.parse(await without.json())).toBeNull();

    expect(await problem(await call(fake, 'GET', '/lookups/candidates/bn:b404/cover'))).toEqual({
      status: 404,
      code: 'common.notFound',
    });
  });

  it('saves an item from a candidate with its source ID and its creators', async () => {
    const searched = await call(fake, 'POST', '/lookups/search', {
      itemType: 'book',
      code: FAKE_CATALOGUE.polishIsbn,
    });
    const [candidate] = CandidateSearch.parse(await searched.json()).candidates;
    const collection = Collection.parse(
      await (await call(fake, 'POST', '/collections', { name: 'Dom' })).json(),
    );
    if (candidate.itemType !== 'book') throw new Error('Expected a book candidate');

    const created = await call(fake, 'POST', `/collections/${collection.id}/items`, {
      itemType: 'book',
      title: candidate.title,
      ownershipStatus: 'owned',
      book: { ...candidate.book, isbn: candidate.book.isbn13 },
      credits: candidate.creators.map(({ name, sortName, sourceKey, role }) => ({
        candidateCreator: { name, sortName, sourceKey },
        role,
      })),
      fromCandidate: candidate.ref,
    });

    expect(created.status).toBe(201);
    const item = Item.parse(await created.json());
    expect(item.externalIds).toEqual(candidate.externalIds);
    expect(item.credits.map(({ creator }) => creator.name)).toEqual(['Olga Tokarczuk']);
  });

  it('answers 400 lookup.invalidIsbn for a book code that is not an ISBN', async () => {
    const response = await call(fake, 'POST', '/lookups/search', {
      itemType: 'book',
      code: '978-83-08-04918-2',
    });

    expect(await problem(response)).toEqual({ status: 400, code: 'lookup.invalidIsbn' });
  });

  it('answers 404 for an unknown candidate and 400 for a body that is neither code nor text', async () => {
    expect(await problem(await call(fake, 'GET', '/lookups/candidates/bn:b404'))).toEqual({
      status: 404,
      code: 'common.notFound',
    });
    expect(
      await problem(await call(fake, 'POST', '/lookups/search', { itemType: 'book' })),
    ).toMatchObject({ status: 400, code: 'request.invalid' });
  });

  it('answers 429 lookup.tooManySearches to a person over 30 searches a minute', async () => {
    const { cookie: eager } = await signedIn(database.db, 'eager');
    const search = (as: string) =>
      call(fake, 'POST', '/lookups/search', { code: FAKE_CATALOGUE.polishIsbn }, as);
    const allowed = await Promise.all(Array.from({ length: 30 }, () => search(eager)));
    expect(allowed.map(({ status }) => status)).toEqual(Array(30).fill(200));

    expect(await problem(await search(eager))).toEqual({
      status: 429,
      code: 'lookup.tooManySearches',
    });
    expect((await search(cookie)).status).toBe(200);
  });

  it('answers 401 without a session', async () => {
    const response = await call(fake, 'POST', '/lookups/search', { code: '1' }, '');

    expect(await problem(response)).toEqual({ status: 401, code: 'auth.unauthenticated' });
  });

  it('reports every live source failed until their adapters are built', async () => {
    const response = await call(real, 'POST', '/lookups/search', {
      itemType: 'vinyl',
      query: 'Komeda',
    });

    expect(CandidateSearch.parse(await response.json())).toEqual({
      candidates: [],
      sources: [
        { source: 'discogs', status: 'failed' },
        { source: 'musicbrainz', status: 'failed' },
      ],
    });
  });
});
