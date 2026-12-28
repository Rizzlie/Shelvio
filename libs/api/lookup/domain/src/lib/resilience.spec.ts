import { systemClock } from '@shelvio/api/clock';
import {
  type CandidateSearch,
  LookupSource,
  SearchCandidates,
  type SearchCandidatesRequest,
  searchOutcome,
} from '@shelvio/shared/contracts';
import { type FakeBehaviour, FakeSource, fakeBook, fakeVinyl } from './fake-source';
import { Lookup } from './lookup';
import { type MetadataSources, SourceBusy } from './metadata-source';

/*
 * Lookups under load and outages. Time is Vitest's fake one, timers and `systemClock` alike, so
 * waits and timeouts pass only when a test moves it.
 */

const POLISH = '9788308049181';
const FOREIGN = '9780441013593';
const BARCODE = '5901234123457';

/** What each source holds here: one record. */
const RECORDS = {
  bn: fakeBook({ ref: 'bn:b1', title: 'Księgi Jakubowe' }, { isbn13: POLISH }),
  eisbn: fakeBook({ ref: `eisbn:${POLISH}`, title: 'Księgi Jakubowe' }, { isbn13: POLISH }),
  openlibrary: fakeBook({ ref: 'openlibrary:OL1M', title: 'Dune' }, { isbn13: FOREIGN }),
  discogs: fakeVinyl({ ref: 'discogs:1', title: 'Astigmatic' }, { barcode: BARCODE }),
  musicbrainz: fakeVinyl({ ref: 'musicbrainz:mb-1', title: 'Astigmatic' }, { barcode: BARCODE }),
} as const satisfies Record<LookupSource, unknown>;

/** A `Lookup` whose sources each hold their record and behave as told. */
function lookupWith(behaviour: Partial<Record<LookupSource, FakeBehaviour>> = {}) {
  const sources = Object.fromEntries(
    LookupSource.options.map((source) => [
      source,
      new FakeSource([{ candidate: RECORDS[source] }], behaviour[source]),
    ]),
  ) as unknown as MetadataSources;
  const lookup = new Lookup({ sources, clock: systemClock, logger: { log: () => undefined } });
  return { lookup, sources };
}

const search = (lookup: Lookup, body: SearchCandidatesRequest) =>
  lookup.searchCandidates(SearchCandidates.parse(body));

const isbn = (code: string): SearchCandidatesRequest => ({ itemType: 'book', code });
const vinyl = (query: string): SearchCandidatesRequest => ({ itemType: 'vinyl', query });

const statuses = ({ sources }: CandidateSearch) =>
  sources.map(({ source, status }) => `${source} ${status}`);

/** Whether `work` has settled, once everything due by now has run. */
async function settled(work: Promise<unknown>): Promise<boolean> {
  let done = false;
  const mark = () => (done = true);
  work.then(mark, mark);
  await vi.advanceTimersByTimeAsync(0);
  return done;
}

describe('Lookup under load and outages', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-28T12:00:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('the limiter', () => {
    it('makes a request over the rate wait for its turn, then asks', async () => {
      const { lookup } = lookupWith();
      await Promise.all([search(lookup, isbn(POLISH)), search(lookup, isbn(POLISH))]);

      // BN takes two a second: the third waits for the next second.
      const third = search(lookup, isbn(POLISH));
      await vi.advanceTimersByTimeAsync(999);
      expect(await settled(third)).toBe(false);
      await vi.advanceTimersByTimeAsync(1);

      expect(statuses(await third)).toEqual(['bn hit']);
    });

    it('skips a source whose turn is over two seconds away, and asks the next one', async () => {
      const { lookup } = lookupWith();
      const waiting = Array.from({ length: 6 }, () => search(lookup, isbn(POLISH)));

      const skipped = search(lookup, isbn(POLISH));
      expect(await settled(skipped)).toBe(true);
      expect(statuses(await skipped)).toEqual(['bn skipped', 'eisbn hit']);

      await vi.advanceTimersByTimeAsync(2000);
      expect((await Promise.all(waiting)).map(statuses)).toEqual(Array(6).fill(['bn hit']));
    });

    it('takes 60 Discogs requests in any minute, reading candidates included', async () => {
      const { lookup } = lookupWith();
      await Promise.all(Array.from({ length: 59 }, () => search(lookup, vinyl('Astigmatic'))));
      await lookup.getCandidate('discogs:1');

      expect(statuses(await search(lookup, vinyl('Astigmatic')))).toEqual([
        'discogs skipped',
        'musicbrainz hit',
      ]);
      await expect(lookup.getCandidate('discogs:1')).rejects.toThrow('discogs');

      await vi.advanceTimersByTimeAsync(60_000);
      expect(statuses(await search(lookup, vinyl('Astigmatic')))).toEqual(['discogs hit']);
    });

    it('believes a source that says fewer requests are left', async () => {
      // As after a restart: Discogs still counts what the last process asked.
      const { lookup } = lookupWith({ discogs: { remaining: 0 } });
      await search(lookup, vinyl('Astigmatic'));

      expect(statuses(await search(lookup, vinyl('Astigmatic')))[0]).toBe('discogs skipped');

      await vi.advanceTimersByTimeAsync(60_000);
      expect(statuses(await search(lookup, vinyl('Astigmatic')))[0]).toBe('discogs hit');
    });
  });

  describe('benching', () => {
    it('leaves a source alone until its Retry-After has passed', async () => {
      const { lookup } = lookupWith({ discogs: { on: ['tłok'], retryAfterMs: 30_000 } });

      expect(statuses(await search(lookup, vinyl('tłok')))[0]).toBe('discogs failed');
      await vi.advanceTimersByTimeAsync(27_000);
      expect(statuses(await search(lookup, vinyl('Astigmatic')))).toEqual([
        'discogs skipped',
        'musicbrainz hit',
      ]);

      await vi.advanceTimersByTimeAsync(3000);
      expect(statuses(await search(lookup, vinyl('Astigmatic')))).toEqual(['discogs hit']);
    });

    it('skips a search already waiting for its turn when the source is benched', async () => {
      const { lookup } = lookupWith({
        musicbrainz: { on: ['tłok'], retryAfterMs: 60_000, delayMs: 500 },
      });
      const refused = search(lookup, vinyl('tłok'));
      const waiting = search(lookup, vinyl('nic takiego'));
      await vi.advanceTimersByTimeAsync(1000);

      expect(statuses(await refused)).toEqual(['discogs miss', 'musicbrainz failed']);
      expect(statuses(await waiting)).toEqual(['discogs miss', 'musicbrainz skipped']);
    });

    it('keeps the longest Retry-After of requests refused together', async () => {
      const { lookup, sources } = lookupWith();
      vi.spyOn(sources.discogs, 'searchByText')
        .mockRejectedValueOnce(new SourceBusy(60_000))
        .mockRejectedValueOnce(new SourceBusy(1000));
      const refused = [search(lookup, vinyl('jeden')), search(lookup, vinyl('dwa'))];
      await vi.advanceTimersByTimeAsync(30_000);
      await Promise.all(refused);

      expect(statuses(await search(lookup, vinyl('Astigmatic')))[0]).toBe('discogs skipped');
    });

    it('keeps asking a source that fails without a Retry-After', async () => {
      const { lookup } = lookupWith({ discogs: { on: ['awaria'] } });

      expect(statuses(await search(lookup, vinyl('awaria')))[0]).toBe('discogs failed');
      expect(statuses(await search(lookup, vinyl('Astigmatic')))).toEqual(['discogs hit']);
    });
  });

  describe('timeouts', () => {
    it('gives a source 5 seconds, then carries on without it', async () => {
      const { lookup } = lookupWith({ bn: { delayMs: 60_000 } });

      const found = search(lookup, isbn(POLISH));
      await vi.advanceTimersByTimeAsync(4999);
      expect(await settled(found)).toBe(false);
      await vi.advanceTimersByTimeAsync(1);

      expect(statuses(await found)).toEqual(['bn failed', 'eisbn hit']);
    });

    it('gives e-ISBN 8 seconds', async () => {
      const { lookup } = lookupWith({ bn: { always: true }, eisbn: { delayMs: 7999 } });

      const found = search(lookup, isbn(POLISH));
      await vi.advanceTimersByTimeAsync(7999);

      expect(statuses(await found)).toEqual(['bn failed', 'eisbn hit']);
    });

    it('tells the source to stop when its time is up', async () => {
      const { lookup, sources } = lookupWith({ openlibrary: { delayMs: 60_000 } });
      const asked = vi.spyOn(sources.openlibrary, 'getCandidate');

      const read = expect(lookup.getCandidate('openlibrary:OL1M')).rejects.toThrow('5000 ms');
      await vi.advanceTimersByTimeAsync(5000);
      await read;

      expect(asked.mock.calls[0][1].signal.aborted).toBe(true);
    });

    it('answers a search within 12 seconds, skipping sources it has no time to ask', async () => {
      const slow = { delayMs: 60_000 };
      const { lookup } = lookupWith({ bn: slow, eisbn: slow });

      const found = search(lookup, isbn(POLISH));
      await vi.advanceTimersByTimeAsync(11_999);
      expect(await settled(found)).toBe(false);
      await vi.advanceTimersByTimeAsync(1);

      expect(statuses(await found)).toEqual(['bn failed', 'eisbn failed', 'openlibrary skipped']);
      expect(searchOutcome(await found)).toBe('unavailable');
    });

    it('keeps what one source found when the other is too slow', async () => {
      const { lookup } = lookupWith({ bn: { delayMs: 60_000 } });

      const found = search(lookup, { itemType: 'book', query: 'Dune' });
      await vi.advanceTimersByTimeAsync(5000);

      expect(statuses(await found)).toEqual(['bn failed', 'openlibrary hit']);
      expect((await found).candidates).toHaveLength(1);
    });
  });
});
