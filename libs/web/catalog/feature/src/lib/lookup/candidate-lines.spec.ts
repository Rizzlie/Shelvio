import type { BookDetails, Candidate, VinylDetails } from '@shelvio/shared/contracts';
import { candidateLines } from './candidate-lines';

const book: BookDetails = {
  subtitle: null,
  publisher: null,
  year: null,
  language: null,
  pageCount: null,
  series: null,
  volumeNumber: null,
  binding: null,
  isbn13: null,
};

const vinyl: VinylDetails = {
  label: null,
  catalogueNumber: null,
  country: null,
  year: null,
  originalYear: null,
  discCount: null,
  size: null,
  speed: null,
  releaseKind: null,
  reissue: false,
  formatNotes: null,
  barcode: null,
};

const fields: Pick<Candidate, 'detail' | 'creators' | 'externalIds'> = {
  detail: 'summary',
  creators: [],
  externalIds: {},
};

describe('candidateLines', () => {
  it('gives a book its creators and year', () => {
    const candidate: Candidate = {
      ...fields,
      ref: 'bn:b1',
      source: 'bn',
      title: 'Bieguni',
      itemType: 'book',
      creators: [
        { name: 'Olga Tokarczuk', sortName: null, role: 'author', sourceKey: null },
        { name: 'Jennifer Croft', sortName: null, role: 'translator', sourceKey: null },
      ],
      book: { ...book, year: 2007 },
    };
    expect(candidateLines(candidate)).toEqual([
      [{ text: 'Olga Tokarczuk, Jennifer Croft' }, { text: '2007' }],
    ]);
  });

  it('tells pressings apart by label and catalogue number, country and format', () => {
    const candidate: Candidate = {
      ...fields,
      ref: 'discogs:1563251',
      source: 'discogs',
      title: 'Astigmatic',
      itemType: 'vinyl',
      discogsReleaseUrl: 'https://www.discogs.com/release/1563251',
      creators: [
        { name: 'Krzysztof Komeda Quintet', sortName: null, role: 'artist', sourceKey: '1' },
      ],
      vinyl: {
        ...vinyl,
        label: 'Polskie Nagrania Muza',
        catalogueNumber: 'XL 0298',
        country: 'PL',
        year: 1966,
        size: '12',
        speed: '33',
      },
    };
    expect(candidateLines(candidate)).toEqual([
      [{ text: 'Krzysztof Komeda Quintet' }, { text: '1966' }],
      [
        { text: 'Polskie Nagrania Muza XL 0298' },
        { text: 'Polska' },
        { text: '12″' },
        { text: '33⅓ RPM' },
      ],
    ]);
  });

  it('leaves out what is empty, and a line with nothing in it', () => {
    const candidate: Candidate = {
      ...fields,
      ref: 'musicbrainz:mb',
      source: 'musicbrainz',
      title: 'Nowe sytuacje',
      itemType: 'vinyl',
      discogsReleaseUrl: null,
      vinyl: { ...vinyl, catalogueNumber: 'PNCD 001' },
    };
    expect(candidateLines(candidate)).toEqual([[{ text: 'PNCD 001' }]]);
  });
});
