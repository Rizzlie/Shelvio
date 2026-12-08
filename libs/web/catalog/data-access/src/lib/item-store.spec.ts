import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import {
  ApplicationRef,
  createEnvironmentInjector,
  EnvironmentInjector,
  signal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { CreateItemRequest, Item, UpdateItemRequest } from '@shelvio/shared/contracts';
import { ItemStore } from './item-store';

const DOM = '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e60';

const solaris: Item = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e70',
  itemType: 'book',
  title: 'Solaris',
  ownershipStatus: 'owned',
  priority: null,
  rating: null,
  consumed: false,
  purchase: { price: null, date: null },
  notes: null,
  credits: [],
  genres: [],
  shelf: null,
  tags: [],
  cover: null,
  photo: null,
  collection: { id: DOM, name: 'Dom', role: 'owner' },
  externalIds: {},
  createdAt: '2026-12-04T10:00:00.000Z',
  updatedAt: '2026-12-04T10:00:00.000Z',
  book: {
    subtitle: null,
    publisher: null,
    year: null,
    language: null,
    pageCount: null,
    series: null,
    volumeNumber: null,
    binding: null,
    isbn13: null,
  },
};
const edenId = '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e71';

const body = {
  itemType: 'book',
  title: 'Solaris (wydanie II)',
  ownershipStatus: 'owned',
  credits: [],
  genreIds: [],
  tagIds: [],
} as const satisfies UpdateItemRequest & CreateItemRequest;

describe('ItemStore', () => {
  let api: HttpTestingController;
  let store: InstanceType<typeof ItemStore>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), ItemStore],
    });
    api = TestBed.inject(HttpTestingController);
    store = TestBed.inject(ItemStore);
  });

  afterEach(() => api.verify());

  async function settle() {
    await TestBed.inject(ApplicationRef).whenStable();
    TestBed.tick();
  }

  /**
   * Opens the item with `id` as the route's frame does: connects it with an injector of its own,
   * and hands back a `close` that ends that connection, as leaving the item does.
   */
  function open(id: string) {
    const page = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    store.forItem(signal(id), { injector: page });
    TestBed.tick();
    return { close: () => page.destroy() };
  }

  const answer = (id: string, item: Item) =>
    vi.waitFor(() => api.expectOne({ method: 'GET', url: `/api/items/${id}` }).flush(item));

  const answerNotFound = (id: string) =>
    vi.waitFor(() =>
      api
        .expectOne({ method: 'GET', url: `/api/items/${id}` })
        .flush(null, { status: 404, statusText: 'Not Found' }),
    );

  it('asks nothing until an item is named', async () => {
    await settle();

    api.expectNone(() => true);
    expect(store.item()).toBeUndefined();
  });

  it('loads the named item', async () => {
    open(solaris.id);
    expect(store.item()).toBeUndefined();

    await answer(solaris.id, solaris);
    await settle();

    expect(store.item()).toEqual(solaris);
  });

  it('asks again each time the item is opened, also the one it already holds', async () => {
    open(solaris.id).close();
    await answer(solaris.id, solaris);
    await settle();

    open(solaris.id);
    await answer(solaris.id, { ...solaris, title: 'Solaris (wydanie II)' });
    await settle();

    expect(store.item()?.title).toBe('Solaris (wydanie II)');
  });

  describe('a missing item', () => {
    let navigate: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    });

    it('holds the 404 as its error and leaves the page to the route frame', async () => {
      open(edenId);
      await answerNotFound(edenId);
      await settle();

      expect(store.itemError()).toMatchObject({ status: 404 });
      expect(store.item()).toBeUndefined();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('asks again when it is opened again after going back', async () => {
      open(edenId).close();
      await answerNotFound(edenId);
      await settle();

      open(edenId);
      await answerNotFound(edenId);
      await settle();

      expect(store.itemError()).toMatchObject({ status: 404 });
    });
  });

  it('writes the saved item into the store, without asking for it again', async () => {
    open(solaris.id);
    await answer(solaris.id, solaris);
    await settle();

    const updating = store.update(body);
    const request = api.expectOne({ method: 'PUT', url: `/api/items/${solaris.id}` });
    expect(request.request.body).toEqual(body);
    request.flush({ ...solaris, title: body.title });

    expect(await updating).toEqual({ ...solaris, title: body.title });
    await settle();
    expect(store.item()?.title).toBe(body.title);
    api.expectNone({ method: 'GET' });
  });

  it('marks the held item owned and writes the answer into the store', async () => {
    const wanted: Item = { ...solaris, ownershipStatus: 'wanted', priority: 'high' };
    open(solaris.id);
    await answer(solaris.id, wanted);
    await settle();

    const purchase = {
      purchasePrice: { amountMinor: 4590, currency: 'PLN' },
      purchaseDate: '2026-12-07',
    } as const;
    const marking = store.markOwned(purchase);
    const request = api.expectOne({ method: 'POST', url: `/api/items/${solaris.id}/mark-owned` });
    expect(request.request.body).toEqual(purchase);
    const owned: Item = {
      ...wanted,
      ownershipStatus: 'owned',
      purchase: { price: purchase.purchasePrice, date: purchase.purchaseDate },
    };
    request.flush(owned);

    expect(await marking).toEqual(owned);
    await settle();
    expect(store.item()).toEqual(owned);
    api.expectNone({ method: 'GET' });
  });

  it('moves the held item and writes the answer into the store', async () => {
    open(solaris.id);
    await answer(solaris.id, solaris);
    await settle();

    const collectionId = '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e99';
    const moving = store.move({ collectionId });
    const request = api.expectOne({ method: 'POST', url: `/api/items/${solaris.id}/move` });
    expect(request.request.body).toEqual({ collectionId });
    const moved: Item = {
      ...solaris,
      collection: { id: collectionId, name: 'Działka', role: 'owner' },
      shelf: null,
    };
    request.flush(moved);

    expect(await moving).toEqual(moved);
    await settle();
    expect(store.item()).toEqual(moved);
    api.expectNone({ method: 'GET' });
  });

  it('sets and removes the held item’s photo, writing each answer into the store', async () => {
    open(solaris.id);
    await answer(solaris.id, solaris);
    await settle();
    const imageId = '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e90';
    const photo = {
      thumbUrl: 'https://img.example.test/thumb.webp',
      largeUrl: 'https://img.example.test/large.webp',
      width: 1200,
      height: 800,
    };

    const setting = store.setPhoto({ imageId });
    const put = api.expectOne({ method: 'PUT', url: `/api/items/${solaris.id}/photo` });
    expect(put.request.body).toEqual({ imageId });
    put.flush({ ...solaris, photo });
    expect((await setting).photo).toEqual(photo);
    await settle();
    expect(store.item()?.photo).toEqual(photo);

    const removing = store.removePhoto();
    api
      .expectOne({ method: 'DELETE', url: `/api/items/${solaris.id}/photo` })
      .flush({ ...solaris, photo: null });
    await removing;
    await settle();
    expect(store.item()?.photo).toBeNull();
    api.expectNone({ method: 'GET' });
  });

  it('deletes the item it holds', async () => {
    open(solaris.id);
    await answer(solaris.id, solaris);
    await settle();

    const removing = store.remove();
    api
      .expectOne({ method: 'DELETE', url: `/api/items/${solaris.id}` })
      .flush(null, { status: 204, statusText: '' });
    await removing;
  });

  it('refuses to change an item before one is named', async () => {
    await expect(store.update(body)).rejects.toThrow(/forItem/);
    await expect(store.remove()).rejects.toThrow(/forItem/);
    await expect(store.markOwned({})).rejects.toThrow(/forItem/);
  });

  it('adds an item to a collection without holding it', async () => {
    const creating = store.create(DOM, body);
    const request = api.expectOne({ method: 'POST', url: `/api/collections/${DOM}/items` });
    expect(request.request.body).toEqual(body);
    request.flush({ ...solaris, title: body.title });

    expect(await creating).toEqual({ ...solaris, title: body.title });
    await settle();
    expect(store.item()).toBeUndefined();
    api.expectNone({ method: 'GET' });
  });
});
