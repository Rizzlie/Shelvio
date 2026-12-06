import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { OrganisationList } from '@shelvio/shared/contracts';
import { type OrganisationKind, OrganisationStore } from './organisation-store';

const DOM = '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e60';
const salon = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e80', name: 'Salon' };

const URLS = {
  shelves: {
    list: `/api/collections/${DOM}/shelves`,
    one: `/api/shelves/${salon.id}`,
    nameTaken: 'shelf.nameTaken',
  },
  tags: {
    list: `/api/collections/${DOM}/tags`,
    one: `/api/tags/${salon.id}`,
    nameTaken: 'tag.nameTaken',
  },
} as const satisfies Record<OrganisationKind, Record<string, string>>;

describe('OrganisationStore', () => {
  let api: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), OrganisationStore],
    });
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  /** The store, connected to `collectionId`, with the tags wanted when `tags` is. */
  function start(collectionId: string | undefined, { tags = false } = {}) {
    const store = TestBed.inject(OrganisationStore);
    // In an injection context, as a view connects it, so the connection lives as long as the test.
    TestBed.runInInjectionContext(() => store.forCollection(signal(collectionId)));
    if (tags) store.loadTags();
    TestBed.tick();
    return store;
  }

  async function settle() {
    await TestBed.inject(ApplicationRef).whenStable();
    TestBed.tick();
  }

  const answerList = (url: string, list: OrganisationList) =>
    vi.waitFor(() => api.expectOne({ method: 'GET', url }).flush(list));

  const problem = (code: string) => ({
    type: 'about:blank',
    title: 'Conflict',
    status: 409,
    code,
    params: {},
  });

  it('asks nothing until there is a collection', () => {
    const store = start(undefined, { tags: true });

    api.expectNone(() => true);
    expect(store.shelves()).toBeUndefined();
    expect(store.tags()).toBeUndefined();
  });

  it('asks for the shelves at once, and for the tags only once they are wanted', async () => {
    const store = start(DOM);
    await answerList(URLS.shelves.list, [{ ...salon, itemCount: 2 }]);
    await settle();
    api.expectNone(URLS.tags.list);
    expect(store.shelves()).toEqual([{ ...salon, itemCount: 2 }]);
    expect(store.tags()).toBeUndefined();

    store.loadTags();
    TestBed.tick();
    await answerList(URLS.tags.list, []);
    await settle();
    expect(store.tags()).toEqual([]);
  });

  it.each(['shelves', 'tags'] as const)(
    '%s: creates, renames and deletes, asking for the list again after each',
    async (kind) => {
      const { list, one } = URLS[kind];
      const store = start(DOM, { tags: true });
      await answerList(URLS.shelves.list, []);
      await answerList(URLS.tags.list, []);
      await settle();

      const created = store.create(kind, 'Salon');
      api.expectOne({ method: 'POST', url: list }).flush(salon);
      expect(await created).toEqual(salon);
      await answerList(list, [{ ...salon, itemCount: 0 }]);
      await settle();
      expect(store[kind]()).toEqual([{ ...salon, itemCount: 0 }]);

      const renamed = store.rename(kind, salon.id, 'Hol');
      const patch = api.expectOne({ method: 'PATCH', url: one });
      expect(patch.request.body).toEqual({ name: 'Hol' });
      patch.flush({ ...salon, name: 'Hol' });
      expect(await renamed).toEqual({ ...salon, name: 'Hol' });
      await answerList(list, [{ ...salon, name: 'Hol', itemCount: 0 }]);

      const removed = store.remove(kind, salon.id);
      api.expectOne({ method: 'DELETE', url: one }).flush(null, { status: 204, statusText: '' });
      await removed;
      await answerList(list, []);
    },
  );

  it.each(['shelves', 'tags'] as const)(
    '%s: a taken name comes back as a refusal, without asking for the list again',
    async (kind) => {
      const { list, one, nameTaken } = URLS[kind];
      const store = start(DOM, { tags: true });
      await answerList(URLS.shelves.list, []);
      await answerList(URLS.tags.list, []);
      await settle();
      const conflict = { status: 409, statusText: 'Conflict' };

      const created = store.create(kind, 'Salon');
      api.expectOne({ method: 'POST', url: list }).flush(problem(nameTaken), conflict);
      expect(await created).toEqual({ refused: 'nameTaken' });

      const renamed = store.rename(kind, salon.id, 'Salon');
      api.expectOne({ method: 'PATCH', url: one }).flush(problem(nameTaken), conflict);
      expect(await renamed).toEqual({ refused: 'nameTaken' });

      await settle();
      api.expectNone(list);
    },
  );

  it('throws any other failure', async () => {
    const store = start(DOM);
    await answerList(URLS.shelves.list, []);
    await settle();

    const created = store.create('shelves', 'Salon');
    api
      .expectOne({ method: 'POST', url: URLS.shelves.list })
      .flush(null, { status: 500, statusText: 'Server Error' });
    await expect(created).rejects.toMatchObject({ status: 500 });
  });
});
