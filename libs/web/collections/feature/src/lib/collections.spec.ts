import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import type { HarnessLoader } from '@angular/cdk/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import {
  provideRouter,
  Router,
  withComponentInputBinding,
  withRouterConfig,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Collection } from '@shelvio/shared/contracts';
import { provideI18n } from '@shelvio/web/shared/i18n';
import { CollectionsNav } from './collections-nav';
import { collectionRoutes } from './collections.routes';

const dom: Collection = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e60', name: 'Dom', role: 'owner' };
const winyle: Collection = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e61',
  name: 'Winyle',
  role: 'owner',
};

@Component({ imports: [CollectionsNav], template: '<app-collections-nav />' })
class Landing {}

describe('collections', () => {
  let harness: RouterTestingHarness;
  let api: HttpTestingController;
  let page: HarnessLoader;
  let overlay: HarnessLoader;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideI18n(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          [
            { path: '', component: Landing },
            { path: 'collections/:collectionId', children: collectionRoutes },
          ],
          withComponentInputBinding(),
          withRouterConfig({ paramsInheritanceStrategy: 'always' }),
        ),
      ],
    });
    api = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    page = TestbedHarnessEnvironment.loader(harness.fixture);
    overlay = TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
  });

  afterEach(() => api.verify());

  const text = () => (harness.fixture.nativeElement as HTMLElement).textContent ?? '';

  /** Answers the next request for the person's collections. */
  const answerList = (collections: Collection[]) =>
    vi.waitFor(() => api.expectOne({ method: 'GET', url: '/api/collections' }).flush(collections));

  /** Opens `url` under `collections/:id`, answering the collection and the list. */
  async function openCollection(url: string, collection: Collection, list = [collection]) {
    const navigation = harness.navigateByUrl(url);
    await vi.waitFor(() => api.expectOne(`/api/collections/${collection.id}`).flush(collection));
    await navigation;
    await answerList(list);
    await vi.waitFor(() => expect(text()).toContain(collection.name));
  }

  const button = (loader: HarnessLoader, text: string | RegExp) =>
    vi.waitFor(() => loader.getHarness(MatButtonHarness.with({ text })));

  describe('"Moje kolekcje" and "Nowa kolekcja"', () => {
    beforeEach(async () => {
      await harness.navigateByUrl('/');
      await answerList([dom, winyle]);
    });

    it('lists the collections, each linking to its page', async () => {
      await vi.waitFor(() => expect(text()).toContain('Moje kolekcje'));

      const links = [...(harness.fixture.nativeElement as HTMLElement).querySelectorAll('nav a')];
      expect(links.map((link) => [link.textContent?.trim(), link.getAttribute('href')])).toEqual([
        ['Dom', `/collections/${dom.id}`],
        ['Winyle', `/collections/${winyle.id}`],
      ]);
    });

    it('creates a collection and opens it', async () => {
      await (await button(page, /Nowa$/)).click();
      const dialog = await overlay.getHarness(MatDialogHarness);
      expect(await dialog.getTitleText()).toBe('Nowa kolekcja');

      await (await dialog.getHarness(MatInputHarness)).setValue('  Płyty  ');
      await (await button(dialog, 'Utwórz')).click();
      const created = api.expectOne({ method: 'POST', url: '/api/collections' });
      expect(created.request.body).toEqual({ name: '  Płyty  ' });
      const plyty: Collection = {
        ...winyle,
        id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e62',
        name: 'Płyty',
      };
      created.flush(plyty);
      await answerList([dom, plyty, winyle]);

      await vi.waitFor(() => api.expectOne(`/api/collections/${plyty.id}`).flush(plyty));
      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(`/collections/${plyty.id}`));
      expect(await overlay.getAllHarnesses(MatDialogHarness)).toEqual([]);
    });

    it('asks for a name instead of creating a collection without one', async () => {
      await (await button(page, /Nowa$/)).click();
      const dialog = await overlay.getHarness(MatDialogHarness);

      await (await dialog.getHarness(MatInputHarness)).setValue('   ');
      await (await button(dialog, 'Utwórz')).click();

      await vi.waitFor(async () => expect(await dialog.getText()).toContain('Podaj nazwę'));
      api.expectNone({ method: 'POST', url: '/api/collections' });
    });
  });

  describe('the collection page', () => {
    it('shows the name, the role, the settings link and the empty state', async () => {
      await openCollection(`/collections/${dom.id}`, dom);

      expect(text()).toContain('Właściciel');
      expect(text()).toContain('Ta kolekcja jest pusta');
      const settings = (harness.fixture.nativeElement as HTMLElement).querySelector(
        'a[href$="/settings"]',
      );
      expect(settings?.getAttribute('href')).toBe(`/collections/${dom.id}/settings`);
    });
  });

  describe('"Ustawienia kolekcji" → "Ogólne"', () => {
    it('opens on the "Ogólne" tab under the collection name', async () => {
      await openCollection(`/collections/${dom.id}/settings`, dom);

      expect(TestBed.inject(Router).url).toBe(`/collections/${dom.id}/settings/general`);
      expect(text()).toContain('Ustawienia kolekcji');
      expect(text()).toContain('Ogólne');
    });

    it('renames the collection and shows the new name', async () => {
      await openCollection(`/collections/${dom.id}/settings/general`, dom);

      const name = await vi.waitFor(() => page.getHarness(MatInputHarness));
      expect(await name.getValue()).toBe('Dom');
      await name.setValue('Dom rodzinny');
      await (await button(page, 'Zapisz')).click();
      const renamed = api.expectOne({ method: 'PATCH', url: `/api/collections/${dom.id}` });
      expect(renamed.request.body).toEqual({ name: 'Dom rodzinny' });
      renamed.flush({ ...dom, name: 'Dom rodzinny' });
      await answerList([{ ...dom, name: 'Dom rodzinny' }]);

      await vi.waitFor(() =>
        expect(harness.fixture.nativeElement.querySelector('h1')?.textContent).toBe('Dom rodzinny'),
      );
      expect(await overlay.getHarnessOrNull(MatDialogHarness)).toBeNull();
    });

    it('deletes the collection only once its exact name is typed, then goes to the landing page', async () => {
      await openCollection(`/collections/${dom.id}/settings/general`, dom);

      await (await button(page, 'Usuń kolekcję')).click();
      const dialog = await overlay.getHarness(MatDialogHarness);
      expect(await dialog.getTitleText()).toBe('Usunąć kolekcję „Dom”?');
      expect(await dialog.getText()).toContain(
        'Kolekcja i wszystkie jej pozycje znikną dla wszystkich osób z dostępem.',
      );
      const confirm = await button(dialog, 'Usuń');
      const typed = await dialog.getHarness(MatInputHarness);

      await typed.setValue('dom');
      expect(await confirm.isDisabled()).toBe(true);
      await typed.setValue('Dom');
      expect(await confirm.isDisabled()).toBe(false);
      await confirm.click();

      await vi.waitFor(() =>
        api
          .expectOne({ method: 'DELETE', url: `/api/collections/${dom.id}` })
          .flush(null, { status: 204, statusText: 'No Content' }),
      );
      await answerList([]);
      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'));
    });

    it('keeps the collection when the deletion is cancelled', async () => {
      await openCollection(`/collections/${dom.id}/settings/general`, dom);

      await (await button(page, 'Usuń kolekcję')).click();
      const dialog = await overlay.getHarness(MatDialogHarness);
      await (await button(dialog, 'Anuluj')).click();

      await vi.waitFor(async () =>
        expect(await overlay.getAllHarnesses(MatDialogHarness)).toEqual([]),
      );
      api.expectNone({ method: 'DELETE', url: `/api/collections/${dom.id}` });
      expect(TestBed.inject(Router).url).toBe(`/collections/${dom.id}/settings/general`);
    });
  });
});
