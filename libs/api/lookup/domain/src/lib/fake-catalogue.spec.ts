import { systemClock } from '@shelvio/api/clock';
import {
  Candidate,
  CandidateSearch,
  SearchCandidates,
  type SearchCandidatesRequest,
  searchOutcome,
} from '@shelvio/shared/contracts';
import { COVER_ORIGINS } from './cover-origins';
import { FAKE_CATALOGUE, fakeSources } from './fake-catalogue';
import { Lookup } from './lookup';

/** Where the covers are here, as the e2e entrypoint wires them. */
const COVERS = 'http://127.0.0.1:4999';
const LOOPBACK = {
  bn: [COVERS],
  eisbn: [COVERS],
  openlibrary: [COVERS],
  discogs: [COVERS],
  musicbrainz: [COVERS],
};

describe('the fake catalogue', () => {
  let lookup: Lookup;

  // A fresh one each time, so no test waits for the sources' rates.
  beforeEach(() => {
    lookup = new Lookup({
      sources: fakeSources({ coverOrigin: COVERS }),
      clock: systemClock,
      coverOrigins: LOOPBACK,
      logger: { log: () => undefined },
    });
  });

  const search = async (body: SearchCandidatesRequest) =>
    CandidateSearch.parse(
      await lookup.searchCandidates({ userId: 'ala' }, SearchCandidates.parse(body)),
    );

  it.each([
    ['a Polish ISBN found in BN', { itemType: 'book', code: FAKE_CATALOGUE.polishIsbn }, 1],
    ['two BN printings', { itemType: 'book', code: FAKE_CATALOGUE.twoPrintingsIsbn }, 2],
    ['an ISBN only e-ISBN knows', { itemType: 'book', code: FAKE_CATALOGUE.eIsbnOnlyIsbn }, 1],
    ['a foreign ISBN in Open Library', { itemType: 'book', code: FAKE_CATALOGUE.foreignIsbn }, 1],
    ['a book text', { itemType: 'book', query: FAKE_CATALOGUE.bookQuery }, 3],
    ['a vinyl barcode', { itemType: 'vinyl', code: FAKE_CATALOGUE.vinylBarcode }, 2],
    ['a vinyl text', { itemType: 'vinyl', query: FAKE_CATALOGUE.vinylQuery }, 5],
    ['a metal record by text', { itemType: 'vinyl', query: FAKE_CATALOGUE.metalQuery }, 1],
    ['a MusicBrainz-only code', { code: FAKE_CATALOGUE.musicBrainzBarcode }, 1],
  ] as const)('finds %s', async (_, body, count) => {
    const found = await search(body);
    expect(found.candidates).toHaveLength(count);
  });

  it.each([
    ['nobody knows an ISBN', { itemType: 'book', code: FAKE_CATALOGUE.unknownIsbn }, 'notFound'],
    ['nobody knows a barcode', { code: FAKE_CATALOGUE.unknownBarcode }, 'notFound'],
    ['every source fails an ISBN', { code: FAKE_CATALOGUE.failingIsbn }, 'unavailable'],
    ['every source fails a barcode', { code: FAKE_CATALOGUE.failingBarcode }, 'unavailable'],
    [
      'every source fails a text',
      { itemType: 'vinyl', query: FAKE_CATALOGUE.failingQuery },
      'unavailable',
    ],
  ] as const)('answers nothing when %s', async (_, body, outcome) => {
    expect(searchOutcome(await search(body))).toBe(outcome);
  });

  it.each([
    ['the BN book, from e-ISBN', FAKE_CATALOGUE.polishIsbn, `${COVERS}/ksiegi-jakubowe.jpg`],
    ['the foreign book', FAKE_CATALOGUE.foreignIsbn, `${COVERS}/dune.jpg`],
    ['a book whose cover never answers', FAKE_CATALOGUE.eIsbnOnlyIsbn, `${COVERS}/never.jpg`],
  ])('has a cover for %s', async (_, code, url) => {
    const [{ ref }] = (await search({ itemType: 'book', code })).candidates;
    expect(await lookup.findCover(ref)).toEqual({ url });
  });

  it('has no covers without a server for them, and none on loopback in the app', async () => {
    const ref = `eisbn:${FAKE_CATALOGUE.polishIsbn}`;
    const deps = { clock: systemClock, logger: { log: () => undefined } };
    const without = new Lookup({ ...deps, sources: fakeSources(), coverOrigins: LOOPBACK });
    const live = new Lookup({
      ...deps,
      sources: fakeSources({ coverOrigin: COVERS }),
      coverOrigins: COVER_ORIGINS,
    });

    expect(await without.findCover(ref)).toBeNull();
    expect(await live.findCover(ref)).toBeNull();
  });

  it('reads every candidate it offers in full', async () => {
    const { candidates } = await search({ itemType: 'vinyl', query: FAKE_CATALOGUE.vinylQuery });
    for (const { ref } of candidates) {
      expect(Candidate.parse(await lookup.getCandidate(ref))).toMatchObject({
        ref,
        detail: 'full',
      });
    }
  });

  it.each([
    ['a foreign book', { itemType: 'book', code: FAKE_CATALOGUE.foreignIsbn }, ['science-fiction']],
    ['a Komeda pressing', { itemType: 'vinyl', code: FAKE_CATALOGUE.vinylBarcode }, ['jazz']],
    ['the TSA record', { itemType: 'vinyl', query: FAKE_CATALOGUE.metalQuery }, ['metal', 'rock']],
    ['the MusicBrainz record', { code: FAKE_CATALOGUE.musicBrainzBarcode }, ['rock']],
  ] as const)('suggests the genres of %s in full only', async (_, body, slugs) => {
    const [summary] = (await search(body)).candidates;
    expect(summary.suggestedGenres).toEqual([]);
    expect(Candidate.parse(await lookup.getCandidate(summary.ref)).suggestedGenres).toEqual(slugs);
  });
});
