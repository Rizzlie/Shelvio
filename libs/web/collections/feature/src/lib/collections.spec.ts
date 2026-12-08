import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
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
import type { Collection, CollectionItemsPage } from '@shelvio/shared/contracts';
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

/** Stands for the app's "Nie znaleziono" screen, which `/404` shows. */
@Component({ template: '<i id="not-found"></i>' })
class NotFound {}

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
        provideLocationMocks(),
        provideRouter(
          [
            { path: '', component: Landing },
            { path: 'collections/:collectionId', children: collectionRoutes },
            { path: '**', component: NotFound },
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

  /** Opens `url` under `collections/:id` and answers the list with `collection` on it. */
  async function openCollection(url: string, collection: Collection, list = [collection]) {
    await harness.navigateByUrl(url);
    await answerList(list);
    await vi.waitFor(() => expect(text()).toContain(collection.name));
  }

  /** Answers the collection page's request for a page of its items. */
  const answerItems = (collection: Collection, page: CollectionItemsPage, cursor?: string) =>
    vi.waitFor(() =>
      api
        .expectOne(
          ({ url, params }) =>
            url === `/api/collections/${collection.id}/items` &&
            params.get('cursor') === (cursor ?? null),
        )
        .flush(page),
    );

  const noItems: CollectionItemsPage = { items: [], nextCursor: null };

  const links = () =>
    [...(harness.fixture.nativeElement as HTMLElement).querySelectorAll('a')].map((link) => [
      link.textContent?.trim(),
      link.getAttribute('href'),
    ]);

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

      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(`/collections/${plyty.id}`));
      // Found at once: the store wrote the API's answer into the list before asking for it again.
      await vi.waitFor(() =>
        expect(harness.fixture.nativeElement.querySelector('h1')?.textContent).toBe('Płyty'),
      );
      await answerItems(plyty, noItems);
      await answerList([dom, plyty, winyle]);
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
    it('shows a loading indicator until the list has answered', async () => {
      // A harness would wait for the app to settle, which it does only once the list arrives.
      const progressBars = () =>
        (harness.fixture.nativeElement as HTMLElement).querySelectorAll('mat-progress-bar').length;
      await harness.navigateByUrl(`/collections/${dom.id}`);

      expect(progressBars()).toBe(1);
      expect(text()).not.toContain('Dom');

      await answerList([dom]);
      await vi.waitFor(() => expect(text()).toContain('Dom'));
      expect(progressBars()).toBe(0);
      await answerItems(dom, noItems);
    });

    it('shows "Nie znaleziono" at the address opened when the list has no such collection', async () => {
      await harness.navigateByUrl(`/collections/${dom.id}/settings/general`);
      await answerList([winyle]);

      await vi.waitFor(() =>
        expect(harness.fixture.nativeElement.querySelector('#not-found')).not.toBeNull(),
      );
      expect(TestBed.inject(Location).path()).toBe(`/collections/${dom.id}/settings/general`);
    });

    it('shows the name, the role, the settings link and, once the API says so, the empty state', async () => {
      await openCollection(`/collections/${dom.id}`, dom);
      expect(text()).not.toContain('Ta kolekcja jest pusta');

      await answerItems(dom, noItems);

      await vi.waitFor(() => expect(text()).toContain('Ta kolekcja jest pusta'));
      expect(text()).toContain('Właściciel');
      expect(links()).toEqual(
        expect.arrayContaining([
          ['Ustawienia kolekcji', `/collections/${dom.id}/settings`],
          ['Dodaj pierwszą pozycję', `/add?collection=${dom.id}`],
        ]),
      );
    });

    it('lists the items newest first with their first creator, each opening its page, and loads 50 more on demand', async () => {
      const solaris = {
        id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e70',
        itemType: 'book',
        title: 'Solaris',
        firstCreator: 'Stanisław Lem',
        cover: null,
        photo: {
          thumbUrl: 'https://images.test/solaris-thumb.webp',
          largeUrl: 'https://images.test/solaris-large.webp',
          width: 1200,
          height: 1600,
        },
      } as const;
      const astigmatic = {
        id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e71',
        itemType: 'vinyl',
        title: 'Astigmatic',
        firstCreator: null,
        cover: null,
        photo: null,
      } as const;
      await openCollection(`/collections/${dom.id}`, dom);
      await answerItems(dom, { items: [solaris], nextCursor: solaris.id });

      await vi.waitFor(() => expect(text()).toContain('Solaris'));
      expect(links()).toContainEqual([expect.stringContaining('Solaris'), `/items/${solaris.id}`]);
      expect(text()).not.toContain('Ta kolekcja jest pusta');

      // A harness click would wait for the app to settle, which it does only once the page arrives.
      const more = [
        ...(harness.fixture.nativeElement as HTMLElement).querySelectorAll('button'),
      ].find((b) => b.textContent?.trim() === 'Pokaż więcej');
      more?.click();
      await answerItems(dom, { items: [astigmatic], nextCursor: null }, solaris.id);

      await vi.waitFor(() => expect(text()).toContain('Astigmatic'));
      const titles = [
        ...(harness.fixture.nativeElement as HTMLElement).querySelectorAll('ul.items li'),
      ].map((li) => [
        li.querySelector('.name')?.textContent?.trim(),
        li.querySelector('.creator')?.textContent?.trim(),
      ]);
      expect(titles).toEqual([
        ['Solaris', 'Stanisław Lem'],
        ['Astigmatic', undefined],
      ]);
      // Each row shows its picture's thumb, or the type's placeholder when it has none.
      const pictures = [
        ...(harness.fixture.nativeElement as HTMLElement).querySelectorAll('ul.items li'),
      ].map((li) => li.querySelector('app-item-picture img')?.getAttribute('src') ?? null);
      expect(pictures).toEqual([solaris.photo.thumbUrl, null]);
      expect(await page.getAllHarnesses(MatButtonHarness.with({ text: 'Pokaż więcej' }))).toEqual(
        [],
      );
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
  describe('"Ustawienia kolekcji" → "Półki i tagi"', () => {
    const shelvesUrl = `/api/collections/${dom.id}/shelves`;
    const tagsUrl = `/api/collections/${dom.id}/tags`;
    const salon = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e80', name: 'Salon', itemCount: 3 };
    const bedroom = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e81', name: 'Sypialnia', itemCount: 1 };
    const gift = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e82', name: 'prezent', itemCount: 2 };

    /** Answers the next request for the collection's shelves or tags. */
    const answer = (url: string, list: unknown[]) =>
      vi.waitFor(() => api.expectOne({ method: 'GET', url }).flush(list));

    /** Opens the tab and answers both lists. */
    async function openTab(shelves = [salon, bedroom], tags = [gift]) {
      await openCollection(`/collections/${dom.id}/settings/organisation`, dom);
      await answer(shelvesUrl, shelves);
      await answer(tagsUrl, tags);
      await vi.waitFor(() => expect(text()).toContain('Salon'));
    }

    /** The section of `heading`'s list. */
    const section = (heading: string) =>
      [...(harness.fixture.nativeElement as HTMLElement).querySelectorAll('section')].find(
        (element) => element.querySelector('h2')?.textContent?.trim() === heading,
      ) as HTMLElement;

    const rows = (heading: string) =>
      [...section(heading).querySelectorAll('li')].map((row) => [
        row.querySelector('.name')?.textContent?.trim(),
        row.querySelector('.count')?.textContent?.trim(),
      ]);

    it('lists shelves and tags with their item counts', async () => {
      await openTab();

      expect(text()).toContain('Półki i tagi');
      expect(rows('Półki')).toEqual([
        ['Salon', '3 pozycje'],
        ['Sypialnia', '1 pozycja'],
      ]);
      expect(rows('Tagi')).toEqual([['prezent', '2 pozycje']]);
    });

    it('adds a shelf with "+ Nowa półka" and shows a taken name under the field', async () => {
      await openTab();

      await (await button(page, 'Nowa półka')).click();
      const name = await vi.waitFor(() => page.getHarness(MatInputHarness));
      await name.setValue('salon');
      await (await button(page, 'Zapisz')).click();
      api.expectOne({ method: 'POST', url: shelvesUrl }).flush(
        {
          type: 'about:blank',
          title: 'Conflict',
          status: 409,
          code: 'shelf.nameTaken',
          params: {},
        },
        { status: 409, statusText: 'Conflict' },
      );
      await vi.waitFor(() =>
        expect(text()).toContain('Półka o tej nazwie już istnieje w tej kolekcji.'),
      );

      await name.setValue('Hol');
      await (await button(page, 'Zapisz')).click();
      const created = api.expectOne({ method: 'POST', url: shelvesUrl });
      expect(created.request.body).toEqual({ name: 'Hol' });
      created.flush({ id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e83', name: 'Hol' });
      await answer(shelvesUrl, [
        { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e83', name: 'Hol', itemCount: 0 },
        salon,
        bedroom,
      ]);

      await vi.waitFor(() => expect(rows('Półki')[0]).toEqual(['Hol', '0 pozycji']));
      expect(await page.getAllHarnesses(MatInputHarness)).toEqual([]);
    });

    it('renames a tag in place', async () => {
      await openTab();

      const tags = await page.getAllHarnesses(MatButtonHarness.with({ text: 'Zmień nazwę' }));
      await tags[2].click();
      const name = await vi.waitFor(() => page.getHarness(MatInputHarness));
      expect(await name.getValue()).toBe('prezent');
      await name.setValue('upominek');
      await (await button(page, 'Zapisz')).click();
      const renamed = api.expectOne({ method: 'PATCH', url: `/api/tags/${gift.id}` });
      expect(renamed.request.body).toEqual({ name: 'upominek' });
      renamed.flush({ id: gift.id, name: 'upominek' });
      await answer(tagsUrl, [{ ...gift, name: 'upominek' }]);

      await vi.waitFor(() => expect(rows('Tagi')).toEqual([['upominek', '2 pozycje']]));
    });

    it('asks before deleting a shelf and a tag, saying what happens to their items', async () => {
      await openTab();
      await (await page.getAllHarnesses(MatButtonHarness.with({ text: 'Usuń' })))[0].click();
      let dialog = await overlay.getHarness(MatDialogHarness);
      expect(await dialog.getTitleText()).toBe('Usunąć półkę „Salon”?');
      expect(await dialog.getText()).toContain('Pozycje z tej półki zostaną bez półki.');
      await (await button(dialog, 'Usuń')).click();
      await vi.waitFor(() =>
        api
          .expectOne({ method: 'DELETE', url: `/api/shelves/${salon.id}` })
          .flush(null, { status: 204, statusText: 'No Content' }),
      );
      await answer(shelvesUrl, [bedroom]);

      await vi.waitFor(() => expect(rows('Półki')).toEqual([['Sypialnia', '1 pozycja']]));
      await (await page.getAllHarnesses(MatButtonHarness.with({ text: 'Usuń' })))[1].click();
      dialog = await overlay.getHarness(MatDialogHarness);
      expect(await dialog.getTitleText()).toBe('Usunąć tag „prezent”?');
      expect(await dialog.getText()).toContain('Tag zostanie usunięty z 2 pozycji.');
      await (await button(dialog, 'Anuluj')).click();
      await vi.waitFor(async () =>
        expect(await overlay.getAllHarnesses(MatDialogHarness)).toEqual([]),
      );
      api.expectNone({ method: 'DELETE', url: `/api/tags/${gift.id}` });
    });
  });
});
