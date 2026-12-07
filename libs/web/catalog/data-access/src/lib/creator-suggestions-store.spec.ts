import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal, type Signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Creator } from '@shelvio/shared/contracts';
import { CreatorSuggestionsStore } from './creator-suggestions-store';

const tokarczuk: Creator = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e80',
  name: 'Olga Tokarczuk',
  sortName: 'Tokarczuk, Olga',
};

describe('CreatorSuggestionsStore', () => {
  let api: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), CreatorSuggestionsStore],
    });
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  /** The store, connected to `query` as a credit row connects what is typed. */
  function start(query: Signal<string>) {
    const store = TestBed.inject(CreatorSuggestionsStore);
    // In an injection context, as a view connects it, so the connection lives as long as the test.
    TestBed.runInInjectionContext(() => store.forQuery(query));
    return store;
  }

  async function settle() {
    await vi.waitFor(() => expect(TestBed.inject(ApplicationRef).isStable).toBeTruthy());
    TestBed.tick();
  }

  /** The search for `typed`, once the resource has sent it. */
  const searchFor = (typed: string) =>
    vi.waitFor(() =>
      api.expectOne(
        ({ url, params }) => url === '/api/creators' && params.get('query') === typed,
      ),
    );

  it('asks nothing while nothing is typed', () => {
    const store = start(signal('   '));
    TestBed.tick();

    api.expectNone(() => true);
    expect(store.suggestions()).toEqual([]);
  });

  it('searches the trimmed text and offers what the API found', async () => {
    const query = signal('');
    const store = start(query);

    query.set(' tokarczuk, olga ');
    TestBed.tick();
    (await searchFor('tokarczuk, olga')).flush([tokarczuk]);
    await settle();

    expect(store.suggestions()).toEqual([tokarczuk]);
  });

  it('cancels the search before when typing again, offering nothing meanwhile', async () => {
    const query = signal('tok');
    const store = start(query);
    TestBed.tick();
    const before = await searchFor('tok');

    query.set('tokarczuk');
    TestBed.tick();
    const after = await searchFor('tokarczuk');

    expect(before.cancelled).toBe(true);
    expect(store.suggestions()).toEqual([]);
    after.flush([tokarczuk]);
    await settle();
    expect(store.suggestions()).toEqual([tokarczuk]);
  });

  it('offers none when the search fails', async () => {
    const store = start(signal('lem'));
    TestBed.tick();
    await vi.waitFor(() =>
      api
        .expectOne(({ url }) => url === '/api/creators')
        .flush(null, { status: 500, statusText: 'Server Error' }),
    );
    await settle();

    expect(store.suggestions()).toEqual([]);
  });
});
