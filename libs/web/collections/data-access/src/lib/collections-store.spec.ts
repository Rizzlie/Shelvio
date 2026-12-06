import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Collection } from '@shelvio/shared/contracts';
import { CollectionsStore } from './collections-store';

const dom: Collection = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e60', name: 'Dom', role: 'owner' };
const winyle: Collection = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e61',
  name: 'Winyle',
  role: 'owner',
};

describe('CollectionsStore', () => {
  let api: HttpTestingController;
  let store: InstanceType<typeof CollectionsStore>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(HttpTestingController);
    store = TestBed.inject(CollectionsStore);
  });

  afterEach(() => api.verify());

  /** Lets the list resource send its request, then answers it. */
  async function answerList(collections: Collection[]) {
    TestBed.tick();
    api.expectOne({ method: 'GET', url: '/api/collections' }).flush(collections);
    await TestBed.inject(ApplicationRef).whenStable();
  }

  it('is empty until the API answers, then lists the collections in its order', async () => {
    expect(store.collections()).toEqual([]);
    expect(store.loaded()).toBe(false);

    await answerList([dom, winyle]);

    expect(store.collections()).toEqual([dom, winyle]);
    expect(store.loaded()).toBe(true);
  });

  describe('one collection by id', () => {
    it('is loading until the list has answered', () => {
      expect(store.byId(dom.id)).toEqual({ state: 'loading' });
      TestBed.tick();
      api.expectOne('/api/collections');
    });

    it('is found on the loaded list', async () => {
      await answerList([dom, winyle]);

      expect(store.byId(winyle.id)).toEqual({ state: 'found', collection: winyle });
    });

    it('is missing when the loaded list has no such collection', async () => {
      await answerList([winyle]);

      expect(store.byId(dom.id)).toEqual({ state: 'missing' });
    });

    it('gives the collection itself once found, and refuses before or without it', async () => {
      expect(() => store.collection(dom.id)).toThrow(/not on the list/);

      await answerList([winyle]);

      expect(store.collection(winyle.id)).toEqual(winyle);
      expect(() => store.collection(dom.id)).toThrow(/not on the list/);
    });
  });

  it('writes a created collection into the list, then asks for the list again', async () => {
    await answerList([winyle]);

    const creating = store.create('Dom');
    const request = api.expectOne({ method: 'POST', url: '/api/collections' });
    expect(request.request.body).toEqual({ name: 'Dom' });
    request.flush(dom);

    await expect(creating).resolves.toEqual(dom);
    expect(store.byId(dom.id)).toEqual({ state: 'found', collection: dom });
    await answerList([dom, winyle]);
    expect(store.collections()).toEqual([dom, winyle]);
  });

  it('writes a renamed collection into the list, then asks for the list again', async () => {
    await answerList([dom, winyle]);

    const renaming = store.rename(dom.id, 'Dom rodzinny');
    const request = api.expectOne({ method: 'PATCH', url: `/api/collections/${dom.id}` });
    expect(request.request.body).toEqual({ name: 'Dom rodzinny' });
    request.flush({ ...dom, name: 'Dom rodzinny' });

    await expect(renaming).resolves.toEqual({ ...dom, name: 'Dom rodzinny' });
    expect(store.collections()).toEqual([{ ...dom, name: 'Dom rodzinny' }, winyle]);
    await answerList([{ ...dom, name: 'Dom rodzinny' }, winyle]);
  });

  it('asks for the list again after a deletion', async () => {
    await answerList([dom, winyle]);

    const removing = store.remove(dom.id);
    api
      .expectOne({ method: 'DELETE', url: `/api/collections/${dom.id}` })
      .flush(null, { status: 204, statusText: 'No Content' });

    await removing;
    await answerList([winyle]);
    expect(store.byId(dom.id)).toEqual({ state: 'missing' });
  });

  it('keeps the last list when asking for it again fails, so an open collection stays found', async () => {
    await answerList([dom]);

    const renaming = store.rename(dom.id, 'Dom rodzinny');
    api
      .expectOne({ method: 'PATCH', url: `/api/collections/${dom.id}` })
      .flush({ ...dom, name: 'Dom rodzinny' });
    await renaming;
    // The open collection's page reads it on every render.
    expect(store.byId(dom.id)).toMatchObject({ state: 'found' });
    TestBed.tick();
    api
      .expectOne({ method: 'GET', url: '/api/collections' })
      .flush(null, { status: 500, statusText: 'Internal Server Error' });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(store.byId(dom.id)).toEqual({
      state: 'found',
      collection: { ...dom, name: 'Dom rodzinny' },
    });
    expect(store.collections()).toEqual([{ ...dom, name: 'Dom rodzinny' }]);
  });

  it('keeps the list when a change fails', async () => {
    await answerList([dom]);

    const renaming = store.rename(dom.id, 'Nowa');
    api
      .expectOne({ method: 'PATCH', url: `/api/collections/${dom.id}` })
      .flush(null, { status: 404, statusText: 'Not Found' });

    await expect(renaming).rejects.toMatchObject({ status: 404 });
    expect(store.collections()).toEqual([dom]);
  });
});
