import { systemClock } from '@shelvio/api/clock';
import { NotFound, ValidationFailed } from '@shelvio/api/errors';
import {
  type Candidate,
  type CandidateSearch,
  LookupSource,
  SearchCandidates,
  type SearchCandidatesRequest,
  searchOutcome,
} from '@shelvio/shared/contracts';
import { COVER_ORIGINS } from './cover-origins';
import { type FakeRecord, FakeSource, fakeBook, fakeVinyl } from './fake-source';
import { Lookup } from './lookup';
import type { MetadataSources } from './metadata-source';

/** Each source's records, or a fake source of its own; a source left out has no records. */
type Script = Partial<Record<LookupSource, readonly FakeRecord[] | FakeSource>>;

/** A `Lookup` over fake sources answering from `script`, logging into `logged`. */
function lookupWith(script: Script, logged: string[] = []): Lookup {
  const sources = Object.fromEntries(
    LookupSource.options.map((source) => {
      const entry = script[source] ?? [];
      return [source, entry instanceof FakeSource ? entry : new FakeSource(entry)];
    }),
  ) as unknown as MetadataSources;
  return new Lookup({
    sources,
    clock: systemClock,
    coverOrigins: COVER_ORIGINS,
    logger: { log: (message) => logged.push(message) },
  });
}

/** Searches with a request body, parsed by the contract as the API would. */
const search = (lookup: Lookup, body: SearchCandidatesRequest) =>
  lookup.searchCandidates({ userId: 'ala' }, SearchCandidates.parse(body));

const refs = ({ candidates }: CandidateSearch) => candidates.map(({ ref }) => ref);

const book = (ref: string, isbn13: string | null, language: string | null = 'pl'): FakeRecord => ({
  candidate: fakeBook({ ref, title: `Książka ${ref}` }, { isbn13, language }),
});

const pressing = (ref: string, barcode: string | null, have: number): FakeRecord => ({
  candidate: fakeVinyl({ ref, title: 'Astigmatic', creators: [] }, { barcode }),
  have,
});

const POLISH = '9788308049181';
const FOREIGN = '9780441013593';
/** A source that is down. */
const FAILS_ALWAYS = new FakeSource([], { always: true });

describe('Lookup', () => {
  describe('book codes', () => {
    it('asks BN first for a Polish ISBN, typed with hyphens, and stops at its hit', async () => {
      const lookup = lookupWith({
        bn: [book('bn:b1', POLISH)],
        eisbn: [book(`eisbn:${POLISH}`, POLISH)],
        openlibrary: [book('openlibrary:OL1M', POLISH)],
      });

      const found = await search(lookup, { itemType: 'book', code: '978-83-08-04918-1' });

      expect(refs(found)).toEqual(['bn:b1']);
      expect(found.sources).toEqual([{ source: 'bn', status: 'hit' }]);
      expect(found.candidates[0].detail).toBe('summary');
    });

    it('offers every record of the first source with a hit, such as two BN printings', async () => {
      const lookup = lookupWith({ bn: [book('bn:b1', POLISH), book('bn:b2', POLISH)] });

      const found = await search(lookup, { itemType: 'book', code: POLISH });

      expect(refs(found)).toEqual(['bn:b1', 'bn:b2']);
    });

    it('goes on to e-ISBN, then Open Library, past a miss and a failure', async () => {
      const lookup = lookupWith({
        bn: FAILS_ALWAYS,
        openlibrary: [book('openlibrary:OL1M', POLISH)],
      });

      const found = await search(lookup, { itemType: 'book', code: POLISH });

      expect(refs(found)).toEqual(['openlibrary:OL1M']);
      expect(found.sources).toEqual([
        { source: 'bn', status: 'failed' },
        { source: 'eisbn', status: 'miss' },
        { source: 'openlibrary', status: 'hit' },
      ]);
    });

    it('asks Open Library first for a foreign ISBN, then BN, and never e-ISBN', async () => {
      const lookup = lookupWith({
        eisbn: [book(`eisbn:${FOREIGN}`, FOREIGN)],
        bn: [book('bn:b9', FOREIGN)],
      });

      const found = await search(lookup, { itemType: 'book', code: FOREIGN });

      expect(refs(found)).toEqual(['bn:b9']);
      expect(found.sources).toEqual([
        { source: 'openlibrary', status: 'miss' },
        { source: 'bn', status: 'hit' },
      ]);
    });

    it('understands an ISBN-10 as its ISBN-13', async () => {
      const lookup = lookupWith({ openlibrary: [book('openlibrary:OL2M', FOREIGN, 'en')] });

      const found = await search(lookup, { itemType: 'book', code: '0 441 01359 7' });

      expect(refs(found)).toEqual(['openlibrary:OL2M']);
    });

    it('refuses an ISBN with a wrong check digit before asking any source', async () => {
      const lookup = lookupWith({ bn: FAILS_ALWAYS, openlibrary: FAILS_ALWAYS });

      await expect(search(lookup, { itemType: 'book', code: '978-83-08-04918-2' })).rejects.toEqual(
        new ValidationFailed('lookup.invalidIsbn', { field: 'code' }),
      );
    });

    it('is not found when every source missed, and unavailable when every source failed', async () => {
      const missed = await search(lookupWith({}), { itemType: 'book', code: POLISH });
      expect(missed.candidates).toEqual([]);
      expect(searchOutcome(missed)).toBe('notFound');

      const failed = await search(
        lookupWith({ bn: FAILS_ALWAYS, eisbn: FAILS_ALWAYS, openlibrary: FAILS_ALWAYS }),
        { itemType: 'book', code: POLISH },
      );
      expect(failed.sources.map(({ status }) => status)).toEqual(['failed', 'failed', 'failed']);
      expect(searchOutcome(failed)).toBe('unavailable');
    });
  });

  describe('book text', () => {
    const titled = (ref: string, isbn13: string | null, language: string): FakeRecord => ({
      candidate: fakeBook({ ref, title: 'Księgi Jakubowe' }, { isbn13, language }),
    });

    it('lists BN first, then Polish editions, with candidates sharing an ISBN collapsed', async () => {
      const lookup = lookupWith({
        openlibrary: [
          titled('openlibrary:OLen', '9780140283297', 'en'),
          titled('openlibrary:OLpl', '9788308060209', 'pl'),
          titled('openlibrary:OLdup', POLISH, 'pl'),
        ],
        bn: [titled('bn:b1', POLISH, 'pl'), titled('bn:b2', null, 'pl')],
      });

      const found = await search(lookup, { itemType: 'book', query: 'księgi jakubowe' });

      expect(refs(found)).toEqual(['bn:b1', 'bn:b2', 'openlibrary:OLpl', 'openlibrary:OLen']);
      expect(found.sources).toEqual([
        { source: 'bn', status: 'hit' },
        { source: 'openlibrary', status: 'hit' },
      ]);
    });

    it('takes at most 20 records per source', async () => {
      const many = Array.from({ length: 25 }, (_, index) =>
        titled(`openlibrary:OL${index}M`, null, 'en'),
      );
      const lookup = lookupWith({ openlibrary: many });

      const found = await search(lookup, { itemType: 'book', query: 'Jakubowe' });

      expect(found.candidates).toHaveLength(20);
    });

    it('keeps the answering source when the other one fails', async () => {
      const lookup = lookupWith({
        bn: FAILS_ALWAYS,
        openlibrary: [titled('openlibrary:OL1M', null, 'pl')],
      });

      const found = await search(lookup, { itemType: 'book', query: 'Jakubowe' });

      expect(refs(found)).toEqual(['openlibrary:OL1M']);
      expect(found.sources).toEqual([
        { source: 'bn', status: 'failed' },
        { source: 'openlibrary', status: 'hit' },
      ]);
    });
  });

  describe('vinyl', () => {
    const BARCODE = '5901234123457';

    it('keeps only pressings with exactly the barcode, most owned first', async () => {
      const lookup = lookupWith({
        discogs: [
          pressing('discogs:1', BARCODE, 10),
          { ...pressing('discogs:2', '5901234123458', 99), codes: [BARCODE] },
          pressing('discogs:3', BARCODE, 50),
          { ...pressing('discogs:4', '5 901234 123457', 20) },
        ],
        musicbrainz: [pressing('musicbrainz:never', BARCODE, 0)],
      });
      // The near match answers the code but carries another barcode; spaces don't count.
      const found = await search(lookup, { itemType: 'vinyl', code: '5901234 123457' });

      expect(refs(found)).toEqual(['discogs:3', 'discogs:1']);
      expect(found.sources).toEqual([{ source: 'discogs', status: 'hit' }]);
    });

    it('takes at most 25 pressings', async () => {
      const many = Array.from({ length: 30 }, (_, index) =>
        pressing(`discogs:${index}`, BARCODE, index),
      );

      const found = await search(lookupWith({ discogs: many }), {
        itemType: 'vinyl',
        code: BARCODE,
      });

      expect(found.candidates).toHaveLength(25);
      expect(found.candidates[0].ref).toBe('discogs:29');
    });

    it('asks MusicBrainz only when Discogs has nothing or fails', async () => {
      const mb = [pressing('musicbrainz:mb-1', BARCODE, 0)];

      const missed = await search(lookupWith({ musicbrainz: mb }), {
        itemType: 'vinyl',
        code: BARCODE,
      });
      expect(refs(missed)).toEqual(['musicbrainz:mb-1']);
      expect(missed.sources).toEqual([
        { source: 'discogs', status: 'miss' },
        { source: 'musicbrainz', status: 'hit' },
      ]);

      const failed = await search(lookupWith({ discogs: FAILS_ALWAYS, musicbrainz: mb }), {
        itemType: 'vinyl',
        code: BARCODE,
      });
      expect(failed.sources).toEqual([
        { source: 'discogs', status: 'failed' },
        { source: 'musicbrainz', status: 'hit' },
      ]);
    });

    it('searches Discogs by text, most owned first, for anything but 12–13 digits', async () => {
      const lookup = lookupWith({
        discogs: [
          {
            ...pressing('discogs:mono', null, 5),
            candidate: fakeVinyl(
              { ref: 'discogs:mono', title: 'Astigmatic' },
              { catalogueNumber: 'XL 0298' },
            ),
          },
          {
            ...pressing('discogs:stereo', null, 40),
            candidate: fakeVinyl(
              { ref: 'discogs:stereo', title: 'Astigmatic' },
              { catalogueNumber: 'SXL 0298' },
            ),
          },
        ],
      });

      expect(refs(await search(lookup, { itemType: 'vinyl', query: 'astigmatic' }))).toEqual([
        'discogs:stereo',
        'discogs:mono',
      ]);
      // Digits, but too few for a barcode: a catalogue number.
      expect(refs(await search(lookup, { itemType: 'vinyl', code: '0298' }))).toEqual([
        'discogs:stereo',
        'discogs:mono',
      ]);
    });
  });

  describe('scans (no item type)', () => {
    const lookup = lookupWith({
      openlibrary: [book('openlibrary:OL1M', FOREIGN)],
      discogs: [
        pressing('discogs:music', '9790123456785', 1),
        pressing('discogs:lp', '5901234123457', 1),
      ],
    });

    it('takes 978 and 979 codes as books, but 9790 and anything else as vinyl', async () => {
      expect(refs(await search(lookup, { code: FOREIGN }))).toEqual(['openlibrary:OL1M']);
      expect(refs(await search(lookup, { code: '9790123456785' }))).toEqual(['discogs:music']);
      expect(refs(await search(lookup, { code: '5901234123457' }))).toEqual(['discogs:lp']);
    });
  });

  describe('getCandidate', () => {
    it('reads the full candidate behind a reference', async () => {
      const lookup = lookupWith({ bn: [book('bn:b1', POLISH)] });

      const candidate: Candidate = await lookup.getCandidate('bn:b1');

      expect(candidate).toMatchObject({ ref: 'bn:b1', source: 'bn', detail: 'full' });
    });

    it('is NotFound for an unknown record or something that is not a reference', async () => {
      const lookup = lookupWith({});

      await expect(lookup.getCandidate('bn:missing')).rejects.toBeInstanceOf(NotFound);
      await expect(lookup.getCandidate('nowhere:1')).rejects.toBeInstanceOf(NotFound);
    });

    it('suggests the Shelvio genres its source genres map to, logging only the others', async () => {
      const logged: string[] = [];
      const lookup = lookupWith(
        {
          discogs: [
            {
              ...pressing('discogs:1', null, 1),
              genreHints: { genres: ['Rock', 'Schlager'], styles: ['Heavy Metal', 'Hard Rock'] },
            },
          ],
        },
        logged,
      );

      const candidate = await lookup.getCandidate('discogs:1');

      expect(candidate.suggestedGenres).toEqual(['metal', 'rock']);
      expect(JSON.stringify(candidate)).not.toContain('Heavy Metal');
      expect(logged).toEqual(['Unmapped discogs genres for discogs:1: "Schlager"']);
    });

    it('suggests nothing and logs nothing for a record without source genres', async () => {
      const logged: string[] = [];
      const lookup = lookupWith({ bn: [book('bn:b1', POLISH)] }, logged);

      expect((await lookup.getCandidate('bn:b1')).suggestedGenres).toEqual([]);
      expect(logged).toEqual([]);
    });
  });

  describe('findCover', () => {
    const E_ISBN_COVER = 'https://e-isbn.pl/IsbnWeb/record/show_cover.jpg?picture_id=1';
    const OPEN_LIBRARY_COVER = 'https://covers.openlibrary.org/b/id/1-L.jpg';
    const ARCHIVE_COVER = 'https://coverartarchive.org/release/mb-1/front-1200';
    const BARCODE = '5901234123457';
    const withCover = (record: FakeRecord, cover: string): FakeRecord => ({ ...record, cover });
    const eisbn = withCover(book(`eisbn:${POLISH}`, POLISH), E_ISBN_COVER);
    const openlibrary = (isbn13: string | null) =>
      withCover(book('openlibrary:OL1M', isbn13), OPEN_LIBRARY_COVER);

    it.each<[string, string, Script, string | null]>([
      [
        'a Polish book from e-ISBN before Open Library',
        'bn:b1',
        { bn: [book('bn:b1', POLISH)], eisbn: [eisbn], openlibrary: [openlibrary(POLISH)] },
        E_ISBN_COVER,
      ],
      [
        'a Polish book e-ISBN has no cover of from Open Library',
        `eisbn:${POLISH}`,
        { eisbn: [book(`eisbn:${POLISH}`, POLISH)], openlibrary: [openlibrary(POLISH)] },
        OPEN_LIBRARY_COVER,
      ],
      [
        'a book from the next source when one fails',
        'bn:b1',
        { bn: [book('bn:b1', POLISH)], eisbn: FAILS_ALWAYS, openlibrary: [openlibrary(POLISH)] },
        OPEN_LIBRARY_COVER,
      ],
      [
        'a book without an ISBN from its own record',
        'openlibrary:OL1M',
        { openlibrary: [openlibrary(null)] },
        OPEN_LIBRARY_COVER,
      ],
      [
        'a Discogs pressing from the Cover Art Archive, by its barcode',
        'discogs:1',
        {
          discogs: [pressing('discogs:1', BARCODE, 1)],
          musicbrainz: [
            withCover(
              { ...pressing('musicbrainz:near', '5901234123464', 0), codes: [BARCODE] },
              'https://coverartarchive.org/release/near/front-1200',
            ),
            withCover(pressing('musicbrainz:mb-1', BARCODE, 0), ARCHIVE_COVER),
          ],
        },
        ARCHIVE_COVER,
      ],
      [
        'nothing for a BN book without an ISBN',
        'bn:b1',
        { bn: [book('bn:b1', null)], eisbn: [eisbn], openlibrary: [openlibrary(POLISH)] },
        null,
      ],
      ['nothing when no source has one', 'bn:b1', { bn: [book('bn:b1', POLISH)] }, null],
    ])('finds the cover of %s', async (_, ref, script, url) => {
      expect(await lookupWith(script).findCover(ref)).toEqual(url && { url });
    });

    it("never gives Discogs' own picture, which may not be stored", async () => {
      const image = 'https://i.discogs.com/picture.jpeg';
      const record: FakeRecord = {
        candidate: fakeVinyl(
          { ref: 'discogs:1', title: 'Astigmatic', discogsImageUrl: image },
          { barcode: BARCODE },
        ),
        cover: image,
      };

      expect(await lookupWith({ discogs: [record] }).findCover('discogs:1')).toBeNull();
    });

    it('refuses a URL outside its source’s origins, logs it, and asks the next source', async () => {
      const logged: string[] = [];
      const lookup = lookupWith(
        {
          eisbn: [withCover(book(`eisbn:${POLISH}`, POLISH), 'http://127.0.0.1:9000/x.jpg')],
          openlibrary: [openlibrary(POLISH)],
        },
        logged,
      );

      expect(await lookup.findCover(`eisbn:${POLISH}`)).toEqual({ url: OPEN_LIBRARY_COVER });
      expect(logged).toEqual([
        'Refused a cover from eisbn outside its origins: http://127.0.0.1:9000/x.jpg',
      ]);
    });

    it('does not read a candidate again that a search has just found', async () => {
      const bn = new FakeSource([book('bn:b1', POLISH)]);
      const read = vi.spyOn(bn, 'getCandidate');
      const lookup = lookupWith({ bn, eisbn: [eisbn] });
      await search(lookup, { itemType: 'book', code: POLISH });

      expect(await lookup.findCover('bn:b1')).toEqual({ url: E_ISBN_COVER });
      expect(read).not.toHaveBeenCalled();
    });

    it('is NotFound for an unknown candidate', async () => {
      await expect(lookupWith({}).findCover('bn:missing')).rejects.toBeInstanceOf(NotFound);
    });
  });
});
