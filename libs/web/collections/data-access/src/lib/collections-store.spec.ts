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

    await answerList([dom, winyle]);

    expect(store.collections()).toEqual([dom, winyle]);
  });

  it('asks for the list again after a change, so names and order are the API’s', async () => {
    await answerList([winyle]);

    const creating = store.create('Dom');
    const request = api.expectOne({ method: 'POST', url: '/api/collections' });
    expect(request.request.body).toEqual({ name: 'Dom' });
    request.flush(dom);

    await expect(creating).resolves.toEqual(dom);
    await answerList([dom, winyle]);
    expect(store.collections()).toEqual([dom, winyle]);
  });

  it('gives a collection as the list now has it', async () => {
    expect(store.latest(dom)).toBe(dom);

    await answerList([{ ...dom, name: 'Dom rodzinny' }]);

    expect(store.latest(dom)).toEqual({ ...dom, name: 'Dom rodzinny' });
    expect(store.latest(winyle)).toBe(winyle);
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
