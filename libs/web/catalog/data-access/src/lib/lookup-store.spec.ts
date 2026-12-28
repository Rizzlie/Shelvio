import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Candidate, CandidateSearch, Problem } from '@shelvio/shared/contracts';
import { LookupStore } from './lookup-store';

const summary: Candidate = {
  ref: 'bn:b1',
  source: 'bn',
  detail: 'summary',
  title: 'Bieguni',
  creators: [
    { name: 'Olga Tokarczuk', sortName: 'Tokarczuk, Olga', role: 'author', sourceKey: null },
  ],
  externalIds: { bn: { recordId: 'b1' } },
  suggestedGenres: [],
  itemType: 'book',
  book: {
    subtitle: null,
    publisher: 'Wydawnictwo Literackie',
    year: 2007,
    language: 'pl',
    pageCount: null,
    series: null,
    volumeNumber: null,
    binding: null,
    isbn13: '9788308039441',
  },
};
const full: Candidate = { ...summary, detail: 'full', book: { ...summary.book, pageCount: 452 } };

describe('LookupStore', () => {
  let api: HttpTestingController;
  let store: InstanceType<typeof LookupStore>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), LookupStore],
    });
    api = TestBed.inject(HttpTestingController);
    store = TestBed.inject(LookupStore);
  });

  afterEach(() => api.verify());

  async function settle() {
    await vi.waitFor(() => expect(TestBed.inject(ApplicationRef).isStable).toBeTruthy());
    TestBed.tick();
  }

  /** The request for the cover of `ref`, once it is made. */
  const coverRequest = (ref: string) =>
    vi.waitFor(() => {
      TestBed.tick();
      return api.expectOne(`/api/lookups/candidates/${encodeURIComponent(ref)}/cover`);
    });

  /** Answers the pending search with `body`, or with a failure `status`; it has no covers. */
  async function answerSearch(body: CandidateSearch | Problem, status = 200) {
    await answerSearchOnly(body, status);
    for (const { ref } of 'candidates' in body ? body.candidates : []) {
      (await coverRequest(ref)).flush(null);
    }
    await settle();
  }

  async function answerSearchOnly(body: CandidateSearch | Problem, status = 200) {
    TestBed.tick();
    await vi.waitFor(() => {
      const request = api.expectOne('/api/lookups/search');
      expect(request.request.method).toBe('POST');
      request.flush(body, { status, statusText: status === 200 ? 'OK' : 'Error' });
    });
  }

  it('asks nothing until a search', () => {
    TestBed.tick();

    api.expectNone(() => true);
    expect(store.state()).toBe('idle');
  });

  it('offers the candidates found, then the chosen one in full', async () => {
    store.search({ itemType: 'book', code: '9788308039441' });
    expect(store.state()).toBe('searching');
    await answerSearch({ candidates: [summary], sources: [{ source: 'bn', status: 'hit' }] });
    expect(store.state()).toBe('found');
    expect(store.results()).toEqual([summary]);

    store.select('bn:b1');
    TestBed.tick();
    expect(store.selected()).toEqual(summary);
    await vi.waitFor(() => api.expectOne('/api/lookups/candidates/bn%3Ab1').flush(full));
    await settle();

    expect(store.selected()).toEqual(full);
  });

  it('tells not found from unavailable, and a failed search is unavailable too', async () => {
    store.search({ itemType: 'vinyl', query: 'nic' });
    await answerSearch({ candidates: [], sources: [{ source: 'discogs', status: 'miss' }] });
    expect(store.state()).toBe('notFound');

    store.search({ itemType: 'vinyl', query: 'nic' });
    await answerSearch({ candidates: [], sources: [{ source: 'discogs', status: 'failed' }] });
    expect(store.state()).toBe('unavailable');

    store.retry();
    await answerSearch(
      { type: 'about:blank', title: 'Error', status: 500, code: 'common.unexpected', params: {} },
      500,
    );
    expect(store.state()).toBe('unavailable');
  });

  it('says when the person searched too often, and searches again when asked', async () => {
    store.search({ itemType: 'book', query: 'Bieguni' });
    await answerSearch(
      {
        type: 'about:blank',
        title: 'Too Many Requests',
        status: 429,
        code: 'lookup.tooManySearches',
        params: {},
      },
      429,
    );
    expect(store.state()).toBe('tooManySearches');

    store.search({ itemType: 'book', query: 'Bieguni' });
    await answerSearch({ candidates: [summary], sources: [{ source: 'bn', status: 'hit' }] });
    expect(store.state()).toBe('found');
  });

  it('names an ISBN the API refused, and forgets everything on clear', async () => {
    store.search({ itemType: 'book', code: '9788308039442' });
    await answerSearch(
      {
        type: 'about:blank',
        title: 'Bad Request',
        status: 400,
        code: 'lookup.invalidIsbn',
        params: {},
      },
      400,
    );
    expect(store.state()).toBe('invalidIsbn');

    store.clear();
    TestBed.tick();
    expect(store.state()).toBe('idle');
    expect(store.results()).toEqual([]);
  });

  describe('covers', () => {
    const books = ['bn:b1', 'bn:b2', 'bn:b3'].map((ref): Candidate => ({ ...summary, ref }));
    const find = async (candidates: Candidate[]) => {
      store.search({ itemType: 'book', query: 'Bieguni' });
      await answerSearchOnly({ candidates, sources: [{ source: 'bn', status: 'hit' }] });
    };
    const url = (name: string) => `https://covers.example.test/${name}.jpg`;

    it('arrive one by one after the results, looked for two at a time', async () => {
      await find(books);
      const first = await coverRequest('bn:b1');
      const second = await coverRequest('bn:b2');
      api.expectNone('/api/lookups/candidates/bn%3Ab3/cover');
      expect(store.state()).toBe('found');
      expect(store.covers().size).toBe(0);

      second.flush({ url: url('two') });
      const third = await coverRequest('bn:b3');
      expect(store.covers()).toEqual(new Map([['bn:b2', url('two')]]));

      first.flush(null);
      third.flush({ url: url('three') });
      await settle();
      expect(store.covers()).toEqual(
        new Map([
          ['bn:b2', url('two')],
          ['bn:b3', url('three')],
        ]),
      );
      expect(store.pictures()).toEqual(store.covers());
    });

    it('are left out when looking for them fails', async () => {
      await find(books.slice(0, 2));
      (await coverRequest('bn:b1')).flush(null, { status: 500, statusText: 'Error' });
      (await coverRequest('bn:b2')).flush({ url: url('two') });
      await settle();

      expect([...store.covers().keys()]).toEqual(['bn:b2']);
    });

    it('are no longer looked for once another search starts', async () => {
      await find(books.slice(0, 1));
      const request = await coverRequest('bn:b1');

      store.search({ itemType: 'book', query: 'Solaris' });
      TestBed.tick();

      expect(request.cancelled).toBe(true);
      await answerSearch({ candidates: [], sources: [{ source: 'bn', status: 'miss' }] });
      expect(store.pictures().size).toBe(0);
    });

    it('are not looked for when Discogs has a picture, which is only shown', async () => {
      const image = 'https://i.discogs.com/1.jpg';
      await find([
        {
          title: 'Astigmatic',
          detail: 'summary',
          creators: [],
          externalIds: {},
          suggestedGenres: [],
          ref: 'discogs:1',
          source: 'discogs',
          itemType: 'vinyl',
          discogsReleaseUrl: 'https://www.discogs.com/release/1',
          discogsImageUrl: image,
          vinyl: {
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
          },
        },
      ]);
      await settle();

      expect(store.pictures()).toEqual(new Map([['discogs:1', image]]));
      expect(store.covers().size).toBe(0);
    });
  });
});
