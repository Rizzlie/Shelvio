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

  /** Answers the pending search with `body`, or with a failure `status`. */
  async function answerSearch(body: CandidateSearch | Problem, status = 200) {
    TestBed.tick();
    await vi.waitFor(() => {
      const request = api.expectOne('/api/lookups/search');
      expect(request.request.method).toBe('POST');
      request.flush(body, { status, statusText: status === 200 ? 'OK' : 'Error' });
    });
    await settle();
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
});
