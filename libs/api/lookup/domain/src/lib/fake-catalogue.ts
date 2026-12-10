import type { CandidateCreator } from '@shelvio/shared/contracts';
import { type FakeRecord, FakeSource, fakeBook, fakeVinyl } from './fake-source';
import type { MetadataSources } from './metadata-source';

/*
 * The scripted catalogue behind `LOOKUP_SOURCES=fake` (spec "Metadata Lookup", fake sources):
 * what local work without network and the e2e tests search. Every case the spec lists has its
 * code here; covers join with ticket 15.
 */

/** The codes and texts of the catalogue's cases, for tests that search them. */
export const FAKE_CATALOGUE = {
  /** A Polish ISBN BN knows ("Księgi Jakubowe"); e-ISBN and Open Library know it too. */
  polishIsbn: '9788308049181',
  /** A Polish ISBN with two BN printings ("Bieguni", 2007 and 2018). */
  twoPrintingsIsbn: '9788308039441',
  /** A Polish ISBN only e-ISBN knows ("Empuzjon"). */
  eIsbnOnlyIsbn: '9788308060209',
  /** A foreign ISBN Open Library knows ("Dune"). */
  foreignIsbn: '9780441013593',
  /** A book text BN and Open Library both answer, sharing one ISBN. */
  bookQuery: 'Tokarczuk',
  /** A vinyl barcode with two Discogs pressings, and a near match Discogs also answers. */
  vinylBarcode: '5901234123457',
  /** A vinyl text with four Discogs pressings, some without a barcode. */
  vinylQuery: 'Komeda Astigmatic',
  /** A vinyl barcode only MusicBrainz knows. */
  musicBrainzBarcode: '5907783421345',
  /** An ISBN no source knows. */
  unknownIsbn: '9788308123454',
  /** A vinyl barcode no source knows. */
  unknownBarcode: '5900000000017',
  /** An ISBN, a barcode and a text every source fails on. */
  failingIsbn: '9788308999998',
  failingBarcode: '5909999999992',
  failingQuery: 'awaria',
} as const;

const TOKARCZUK: CandidateCreator = {
  name: 'Olga Tokarczuk',
  sortName: 'Tokarczuk, Olga',
  role: 'author',
  sourceKey: null,
};

const bn: readonly FakeRecord[] = [
  {
    candidate: fakeBook(
      {
        ref: 'bn:b0000006108474',
        title: 'Księgi Jakubowe',
        creators: [TOKARCZUK],
        externalIds: { bn: { recordId: 'b0000006108474' } },
      },
      {
        subtitle: 'albo Wielka podróż przez siedem granic, pięć języków i trzy duże religie',
        publisher: 'Wydawnictwo Literackie',
        year: 2014,
        language: 'pl',
        pageCount: 912,
        binding: 'hardcover',
        isbn13: FAKE_CATALOGUE.polishIsbn,
      },
    ),
  },
  ...[
    { recordId: 'b0000004302511', year: 2007, binding: 'hardcover' as const },
    { recordId: 'b0000007744120', year: 2018, binding: 'paperback' as const },
  ].map(({ recordId, year, binding }): FakeRecord => ({
    candidate: fakeBook(
      {
        ref: `bn:${recordId}`,
        title: 'Bieguni',
        creators: [TOKARCZUK],
        externalIds: { bn: { recordId } },
      },
      {
        publisher: 'Wydawnictwo Literackie',
        year,
        language: 'pl',
        pageCount: 452,
        binding,
        isbn13: FAKE_CATALOGUE.twoPrintingsIsbn,
      },
    ),
  })),
];

const eisbn: readonly FakeRecord[] = [
  {
    candidate: fakeBook(
      {
        ref: `eisbn:${FAKE_CATALOGUE.polishIsbn}`,
        title: 'Księgi Jakubowe',
        creators: [TOKARCZUK],
      },
      { publisher: 'Wydawnictwo Literackie', year: 2014, isbn13: FAKE_CATALOGUE.polishIsbn },
    ),
  },
  {
    candidate: fakeBook(
      { ref: `eisbn:${FAKE_CATALOGUE.eIsbnOnlyIsbn}`, title: 'Empuzjon', creators: [TOKARCZUK] },
      {
        subtitle: 'Horror przyrodoleczniczy',
        publisher: 'Wydawnictwo Literackie',
        year: 2022,
        language: 'pl',
        pageCount: 392,
        isbn13: FAKE_CATALOGUE.eIsbnOnlyIsbn,
      },
    ),
  },
];

const openlibrary: readonly FakeRecord[] = [
  {
    candidate: fakeBook(
      {
        ref: 'openlibrary:OL26242482M',
        title: 'Dune',
        creators: [
          { name: 'Frank Herbert', sortName: null, role: 'author', sourceKey: 'OL79034A' },
        ],
        externalIds: { openLibrary: { editionId: 'OL26242482M', workId: 'OL893415W' } },
      },
      {
        publisher: 'Ace Books',
        year: 2005,
        language: 'en',
        pageCount: 528,
        binding: 'paperback',
        isbn13: FAKE_CATALOGUE.foreignIsbn,
      },
    ),
  },
  {
    candidate: fakeBook(
      {
        ref: 'openlibrary:OL50982390M',
        title: 'Księgi Jakubowe',
        creators: [{ ...TOKARCZUK, sortName: null, sourceKey: 'OL7350961A' }],
        externalIds: { openLibrary: { editionId: 'OL50982390M', workId: 'OL20633590W' } },
      },
      {
        publisher: 'Wydawnictwo Literackie',
        year: 2014,
        language: 'pl',
        isbn13: FAKE_CATALOGUE.polishIsbn,
      },
    ),
  },
  {
    candidate: fakeBook(
      {
        ref: 'openlibrary:OL27303721M',
        title: 'Flights',
        creators: [
          { ...TOKARCZUK, sortName: null, sourceKey: 'OL7350961A' },
          { name: 'Jennifer Croft', sortName: null, role: 'translator', sourceKey: 'OL7487342A' },
        ],
        externalIds: { openLibrary: { editionId: 'OL27303721M', workId: 'OL19717913W' } },
      },
      { publisher: 'Riverhead Books', year: 2018, language: 'en', isbn13: '9780140283297' },
    ),
  },
];

const KOMEDA: CandidateCreator = {
  name: 'Krzysztof Komeda Quintet',
  sortName: null,
  role: 'artist',
  sourceKey: '1048123',
};

/** One Komeda "Astigmatic" pressing on Discogs. */
const astigmatic = (
  releaseId: number,
  have: number,
  vinyl: Parameters<typeof fakeVinyl>[1],
  codes?: readonly string[],
): FakeRecord => ({
  candidate: fakeVinyl(
    {
      ref: `discogs:${releaseId}`,
      title: 'Astigmatic',
      creators: [KOMEDA],
      externalIds: { discogs: { releaseId, masterId: 284519 } },
      discogsReleaseUrl: `https://www.discogs.com/release/${releaseId}`,
    },
    { discCount: 1, size: '12', speed: '33', releaseKind: 'album', originalYear: 1966, ...vinyl },
  ),
  have,
  codes,
});

const discogs: readonly FakeRecord[] = [
  astigmatic(1563251, 410, {
    label: 'Polskie Nagrania Muza',
    catalogueNumber: 'XL 0298',
    country: 'PL',
    year: 1966,
    formatNotes: 'mono',
  }),
  astigmatic(2214866, 650, {
    label: 'Polskie Nagrania Muza',
    catalogueNumber: 'SXL 0298',
    country: 'PL',
    year: 1966,
    formatNotes: 'stereo',
  }),
  astigmatic(9183326, 920, {
    label: 'Polskie Nagrania Muza',
    catalogueNumber: 'PNLP 0298',
    country: 'PL',
    year: 2016,
    reissue: true,
    formatNotes: '180 g',
    barcode: FAKE_CATALOGUE.vinylBarcode,
  }),
  astigmatic(4467180, 120, {
    label: 'Polskie Nagrania Muza',
    catalogueNumber: 'ULX-122-P',
    country: 'JP',
    year: 1974,
    reissue: true,
  }),
  astigmatic(
    12554032,
    300,
    {
      label: 'Warner Music Poland',
      catalogueNumber: '0190295573234',
      country: 'PL',
      year: 2020,
      reissue: true,
      barcode: FAKE_CATALOGUE.vinylBarcode,
    },
    [FAKE_CATALOGUE.vinylBarcode],
  ),
  // A near match Discogs answers for the barcode: the orchestrator drops it.
  {
    candidate: fakeVinyl(
      {
        ref: 'discogs:13001977',
        title: 'Muzyka Krzysztofa Komedy',
        creators: [KOMEDA],
        externalIds: { discogs: { releaseId: 13001977, masterId: null } },
        discogsReleaseUrl: 'https://www.discogs.com/release/13001977',
      },
      { label: 'Polskie Nagrania Muza', year: 2019, barcode: '5901234123464' },
    ),
    have: 999,
    codes: [FAKE_CATALOGUE.vinylBarcode],
  },
];

const musicbrainz: readonly FakeRecord[] = [
  {
    candidate: fakeVinyl(
      {
        ref: 'musicbrainz:3b7a2c1e-5d4f-4e8a-9c6b-1f2e3d4c5b6a',
        title: 'Nowe sytuacje',
        creators: [
          {
            name: 'Republika',
            sortName: null,
            role: 'artist',
            sourceKey: '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d',
          },
        ],
        externalIds: {
          musicBrainz: {
            releaseId: '3b7a2c1e-5d4f-4e8a-9c6b-1f2e3d4c5b6a',
            releaseGroupId: '7c6d5e4f-3a2b-4c1d-9e8f-7a6b5c4d3e2f',
          },
        },
      },
      {
        label: 'Polton',
        country: 'PL',
        year: 2023,
        originalYear: 1983,
        discCount: 1,
        size: '12',
        speed: '33',
        releaseKind: 'album',
        reissue: true,
        barcode: FAKE_CATALOGUE.musicBrainzBarcode,
      },
    ),
  },
];

/** Every source fails on these, as during an outage. */
const failures = {
  on: [FAKE_CATALOGUE.failingIsbn, FAKE_CATALOGUE.failingBarcode, FAKE_CATALOGUE.failingQuery],
};

/** The scripted catalogue, one fake per source: what `LOOKUP_SOURCES=fake` wires. */
export const fakeSources = (): MetadataSources => ({
  bn: new FakeSource(bn, failures),
  eisbn: new FakeSource(eisbn, failures),
  openlibrary: new FakeSource(openlibrary, failures),
  discogs: new FakeSource(discogs, failures),
  musicbrainz: new FakeSource(musicbrainz, failures),
});
