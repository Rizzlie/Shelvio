import type { BookDetails, Candidate, VinylDetails } from '@shelvio/shared/contracts';
import { candidateRow } from './candidate-row';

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

const fields: Pick<Candidate, 'detail' | 'creators' | 'externalIds' | 'suggestedGenres'> = {
  detail: 'summary',
  suggestedGenres: [],
  creators: [],
  externalIds: {},
};

describe('candidateRow', () => {
  it('gives a book its creators, year and publisher', () => {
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
      book: { ...book, year: 2007, publisher: 'Wydawnictwo Literackie' },
    };
    expect(candidateRow(candidate)).toEqual({
      creators: 'Olga Tokarczuk, Jennifer Croft',
      year: 2007,
      details: [{ text: 'Wydawnictwo Literackie' }],
    });
  });

  it('tells pressings apart by label, catalogue number, country, reissue and format notes', () => {
    const candidate: Candidate = {
      ...fields,
      ref: 'discogs:9183326',
      source: 'discogs',
      title: 'Astigmatic',
      itemType: 'vinyl',
      discogsReleaseUrl: 'https://www.discogs.com/release/9183326',
      discogsImageUrl: null,
      creators: [
        { name: 'Krzysztof Komeda Quintet', sortName: null, role: 'artist', sourceKey: '1' },
      ],
      vinyl: {
        ...vinyl,
        label: 'Polskie Nagrania Muza',
        catalogueNumber: 'PNLP 0298',
        country: 'PL',
        year: 2016,
        size: '12',
        speed: '33',
        reissue: true,
        formatNotes: '180 g',
      },
    };
    expect(candidateRow(candidate)).toEqual({
      creators: 'Krzysztof Komeda Quintet',
      year: 2016,
      details: [
        { text: 'Polskie Nagrania Muza' },
        { text: 'PNLP 0298' },
        { text: 'Polska' },
        { key: 'values.reissue' },
        { text: '180 g' },
      ],
    });
  });

  it('leaves out what is empty', () => {
    const candidate: Candidate = {
      ...fields,
      ref: 'musicbrainz:mb',
      source: 'musicbrainz',
      title: 'Nowe sytuacje',
      itemType: 'vinyl',
      discogsReleaseUrl: null,
      discogsImageUrl: null,
      vinyl: { ...vinyl, catalogueNumber: 'PNCD 001' },
    };
    expect(candidateRow(candidate)).toEqual({
      creators: '',
      year: null,
      details: [{ text: 'PNCD 001' }],
    });
  });
});
