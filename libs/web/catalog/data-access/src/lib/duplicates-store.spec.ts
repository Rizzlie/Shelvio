import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal, type Signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Duplicate, DuplicatesQuery } from '@shelvio/shared/contracts';
import { DuplicatesStore } from './duplicates-store';

const dom = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e60', name: 'Dom' };
const owned: Duplicate = {
  itemId: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e70',
  title: 'Księgi Jakubowe',
  collection: dom,
  ownershipStatus: 'owned',
};
const wanted: Duplicate = {
  ...owned,
  itemId: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e71',
  ownershipStatus: 'wanted',
};

describe('DuplicatesStore', () => {
  let api: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), DuplicatesStore],
    });
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  /** The store, connected to `edition` as the notice connects it. */
  function start(edition: Signal<DuplicatesQuery | undefined>) {
    const store = TestBed.inject(DuplicatesStore);
    // In an injection context, as a view connects it, so the connection lives as long as the test.
    TestBed.runInInjectionContext(() => store.forEdition(edition));
    TestBed.tick();
    return store;
  }

  async function settle() {
    await vi.waitFor(() => expect(TestBed.inject(ApplicationRef).isStable).toBeTruthy());
    TestBed.tick();
  }

  it('asks nothing until there is an edition', () => {
    const store = start(signal(undefined));

    api.expectNone(() => true);
    expect(store.duplicate()).toBeUndefined();
  });

  it('gives the first item of the edition, leaving out the one excluded', async () => {
    const store = start(signal({ isbn13: '9788308049181', excludeItemId: wanted.itemId }));
    api
      .expectOne(`/api/duplicates?isbn13=9788308049181&excludeItemId=${wanted.itemId}`)
      .flush([owned, wanted]);
    await settle();

    expect(store.duplicate()).toEqual(owned);
  });

  it('asks again for another edition only, dropping the old answer at once', async () => {
    const edition = signal<DuplicatesQuery>({ isbn13: '9788308049181' });
    const store = start(edition);
    api.expectOne('/api/duplicates?isbn13=9788308049181').flush([owned]);
    await settle();

    edition.set({ isbn13: '9788308049181' });
    TestBed.tick();
    api.expectNone(() => true);
    expect(store.duplicate()).toEqual(owned);

    edition.set({ discogsReleaseId: 9183326 });
    TestBed.tick();
    expect(store.duplicate()).toBeUndefined();
    api.expectOne('/api/duplicates?discogsReleaseId=9183326').flush([]);
    await settle();
    expect(store.duplicate()).toBeUndefined();
  });

  it('gives none when the check fails', async () => {
    const store = start(signal({ isbn13: '9788308049181' }));
    api
      .expectOne('/api/duplicates?isbn13=9788308049181')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await settle();

    expect(store.duplicate()).toBeUndefined();
  });
});
