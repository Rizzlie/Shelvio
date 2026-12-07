import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal, type Signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Genre, ItemType } from '@shelvio/shared/contracts';
import { GenreListStore } from './genre-list-store';

const fantasy: Genre = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e90',
  slug: 'fantasy',
  name: 'Fantasy',
};
const jazz: Genre = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e91', slug: 'jazz', name: 'Jazz' };

describe('GenreListStore', () => {
  let api: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), GenreListStore],
    });
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  /** The store, connected to `itemType` as the genre picker connects its type. */
  function start(itemType: Signal<ItemType | undefined>) {
    const store = TestBed.inject(GenreListStore);
    // In an injection context, as a view connects it, so the connection lives as long as the test.
    TestBed.runInInjectionContext(() => store.forItemType(itemType));
    return store;
  }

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
    const list = start(signal(undefined));
    TestBed.tick();

    api.expectNone(() => true);
    expect(list.genres()).toEqual([]);
  });

  it("offers the type's list, and asks again for another type", async () => {
    const itemType = signal<ItemType>('book');
    const list = start(itemType);
    TestBed.tick();
    await answer('book', [fantasy]);
    await settle();
    expect(list.genres()).toEqual([fantasy]);

    itemType.set('vinyl');
    TestBed.tick();
    expect(list.genres()).toEqual([]);
    await answer('vinyl', [jazz]);
    await settle();

    expect(list.genres()).toEqual([jazz]);
  });

  it('offers none when the list fails', async () => {
    const list = start(signal<ItemType>('book'));
    TestBed.tick();
    await vi.waitFor(() =>
      api
        .expectOne(({ url }) => url === '/api/genres')
        .flush(null, { status: 500, statusText: 'Server Error' }),
    );
    await settle();

    expect(list.genres()).toEqual([]);
  });
});
