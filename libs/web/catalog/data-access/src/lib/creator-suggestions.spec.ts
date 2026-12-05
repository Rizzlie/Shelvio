import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import {
  ApplicationRef,
  Injector,
  runInInjectionContext,
  signal,
  type Signal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Creator } from '@shelvio/shared/contracts';
import { creatorSuggestions } from './creator-suggestions';

const tokarczuk: Creator = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e80',
  name: 'Olga Tokarczuk',
  sortName: 'Tokarczuk, Olga',
};

describe('creatorSuggestions', () => {
  let api: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  const start = (query: Signal<string>) =>
    runInInjectionContext(TestBed.inject(Injector), () => creatorSuggestions(query));

  async function settle() {
    await vi.waitFor(() => expect(TestBed.inject(ApplicationRef).isStable).toBeTruthy());
    TestBed.tick();
  }

  it('asks nothing while nothing is typed', () => {
    const suggestions = start(signal('   '));
    TestBed.tick();

    api.expectNone(() => true);
    expect(suggestions()).toEqual([]);
  });

  it('searches the trimmed text and offers what the API found', async () => {
    const query = signal('');
    const suggestions = start(query);

    query.set(' tokarczuk, olga ');
    TestBed.tick();
    await vi.waitFor(() =>
      api
        .expectOne(
          ({ url, params }) => url === '/api/creators' && params.get('query') === 'tokarczuk, olga',
        )
        .flush([tokarczuk]),
    );
    await settle();

    expect(suggestions()).toEqual([tokarczuk]);
  });

  it('offers none when the search fails', async () => {
    const suggestions = start(signal('lem'));
    TestBed.tick();
    await vi.waitFor(() =>
      api
        .expectOne(({ url }) => url === '/api/creators')
        .flush(null, {
          status: 500,
          statusText: 'Server Error',
        }),
    );
    await settle();

    expect(suggestions()).toEqual([]);
  });
});
