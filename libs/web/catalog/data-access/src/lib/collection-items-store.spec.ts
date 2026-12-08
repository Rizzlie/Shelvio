import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal, type Signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { CollectionItemsPage, ItemSummary } from '@shelvio/shared/contracts';
import { CollectionItemsStore } from './collection-items-store';

const dom = '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e60';
const plyty = '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e61';

const item = (n: number, title: string): ItemSummary => ({
  id: `01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e7${n}`,
  itemType: 'book',
  title,
  firstCreator: null,
  cover: null,
  photo: null,
});
const solaris = item(0, 'Solaris');
const eden = item(1, 'Eden');
const fiasko = item(2, 'Fiasko');

describe('CollectionItemsStore', () => {
  let api: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), CollectionItemsStore],
    });
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  /** The store, connected to `collectionId` as a page connects its route's id. */
  function start(collectionId: Signal<string>) {
    const store = TestBed.inject(CollectionItemsStore);
    // In an injection context, as a view connects it, so the connection lives as long as the test.
    TestBed.runInInjectionContext(() => store.forCollection(collectionId));
    return store;
  }

  /** Lets the resource send its request, then answers the page for `collection` after `cursor`. */
  async function answer(collection: string, page: CollectionItemsPage, cursor?: string) {
    TestBed.tick();
    await vi.waitFor(() =>
      api
        .expectOne(
          ({ url, params }) =>
            url === `/api/collections/${collection}/items` &&
            params.get('cursor') === (cursor ?? null),
        )
        .flush(page),
    );
    await vi.waitFor(() => expect(TestBed.inject(ApplicationRef).isStable).toBeTruthy());
    TestBed.tick();
  }

  it('asks nothing until a collection is connected', () => {
    const items = TestBed.inject(CollectionItemsStore);
    TestBed.tick();

    api.expectNone(() => true);
    expect(items.loaded()).toBe(false);
    expect(items.items()).toEqual([]);
  });

  it('is not loaded until the first page arrives, then knows an empty collection', async () => {
    const items = start(signal(dom));
    expect(items.loaded()).toBe(false);

    await answer(dom, { items: [], nextCursor: null });

    expect(items.loaded()).toBe(true);
    expect(items.items()).toEqual([]);
    expect(items.hasMore()).toBe(false);
  });

  it('appends each next page, and starts over for another collection', async () => {
    const collection = signal(dom);
    const items = start(collection);
    await answer(dom, { items: [solaris], nextCursor: solaris.id });
    expect(items.hasMore()).toBe(true);

    items.loadMore();
    await answer(dom, { items: [eden], nextCursor: null }, solaris.id);
    expect(items.items()).toEqual([solaris, eden]);
    expect(items.hasMore()).toBe(false);

    collection.set(plyty);
    await answer(plyty, { items: [fiasko], nextCursor: null });
    expect(items.items()).toEqual([fiasko]);
  });
});
