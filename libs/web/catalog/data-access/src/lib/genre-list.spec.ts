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
import type { Genre, ItemType } from '@shelvio/shared/contracts';
import { genreList } from './genre-list';

const fantasy: Genre = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e90',
  slug: 'fantasy',
  name: 'Fantasy',
};
const jazz: Genre = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e91', slug: 'jazz', name: 'Jazz' };

describe('genreList', () => {
  let api: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  const start = (itemType: Signal<ItemType | undefined>) =>
    runInInjectionContext(TestBed.inject(Injector), () => genreList(itemType));

  async function settle() {
    await vi.waitFor(() => expect(TestBed.inject(ApplicationRef).isStable).toBeTruthy());
    TestBed.tick();
  }

  /** Answers the request for `itemType`'s list with `genres`. */
  const answer = (itemType: ItemType, genres: Genre[]) =>
    vi.waitFor(() =>
      api
        .expectOne(
          ({ url, params }) => url === '/api/genres' && params.get('itemType') === itemType,
        )
        .flush(genres),
    );

  it('asks nothing until there is a type', () => {
    const genres = start(signal(undefined));
    TestBed.tick();

    api.expectNone(() => true);
    expect(genres()).toEqual([]);
  });

  it("offers the type's list, and asks again for another type", async () => {
    const itemType = signal<ItemType>('book');
    const genres = start(itemType);
    TestBed.tick();
    await answer('book', [fantasy]);
    await settle();
    expect(genres()).toEqual([fantasy]);

    itemType.set('vinyl');
    TestBed.tick();
    expect(genres()).toEqual([]);
    await answer('vinyl', [jazz]);
    await settle();

    expect(genres()).toEqual([jazz]);
  });

  it('offers none when the list fails', async () => {
    const genres = start(signal<ItemType>('book'));
    TestBed.tick();
    await vi.waitFor(() =>
      api
        .expectOne(({ url }) => url === '/api/genres')
        .flush(null, { status: 500, statusText: 'Server Error' }),
    );
    await settle();

    expect(genres()).toEqual([]);
  });
});
