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
import type { OrganisationList } from '@shelvio/shared/contracts';
import { type OrganisationKind, organisationEntries } from './organisation-entries';

const DOM = '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e60';
const salon = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e80', name: 'Salon' };

describe('organisationEntries', () => {
  let api: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  const start = (kind: OrganisationKind, collectionId: Signal<string | undefined>) =>
    runInInjectionContext(TestBed.inject(Injector), () => organisationEntries(kind, collectionId));

  async function settle() {
    await vi.waitFor(() => expect(TestBed.inject(ApplicationRef).isStable).toBeTruthy());
    TestBed.tick();
  }

  const answerList = (url: string, list: OrganisationList) =>
    vi.waitFor(() => api.expectOne({ method: 'GET', url }).flush(list));

  it('asks nothing until there is a collection', () => {
    const shelves = start('shelves', signal(undefined));
    TestBed.tick();

    api.expectNone(() => true);
    expect(shelves.entries()).toEqual([]);
    expect(shelves.loaded()).toBe(false);
  });

  it.each([
    ['shelves', `/api/collections/${DOM}/shelves`, `/api/shelves/${salon.id}`],
    ['tags', `/api/collections/${DOM}/tags`, `/api/tags/${salon.id}`],
  ] as const)(
    '%s: lists, then creates, renames and deletes, asking for the list again after each',
    async (kind, listUrl, oneUrl) => {
      const entries = start(kind, signal(DOM));
      TestBed.tick();
      await answerList(listUrl, []);
      await settle();
      expect(entries.loaded()).toBe(true);
      expect(entries.entries()).toEqual([]);

      const created = entries.create('Salon');
      api.expectOne({ method: 'POST', url: listUrl }).flush(salon);
      expect(await created).toEqual(salon);
      await answerList(listUrl, [{ ...salon, itemCount: 0 }]);
      await settle();
      expect(entries.entries()).toEqual([{ ...salon, itemCount: 0 }]);

      const renamed = entries.rename(salon.id, 'Hol');
      const patch = api.expectOne({ method: 'PATCH', url: oneUrl });
      expect(patch.request.body).toEqual({ name: 'Hol' });
      patch.flush({ ...salon, name: 'Hol' });
      await renamed;
      await answerList(listUrl, [{ ...salon, name: 'Hol', itemCount: 0 }]);

      const removed = entries.remove(salon.id);
      api.expectOne({ method: 'DELETE', url: oneUrl }).flush(null, { status: 204, statusText: '' });
      await removed;
      await answerList(listUrl, []);
    },
  );
});
