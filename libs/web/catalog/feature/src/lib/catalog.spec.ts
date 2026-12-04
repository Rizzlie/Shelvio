import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { TestBed } from '@angular/core/testing';
import { MatButtonToggleHarness } from '@angular/material/button-toggle/testing';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSnackBarHarness } from '@angular/material/snack-bar/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Collection, CreateItemRequest, Item } from '@shelvio/shared/contracts';
import { provideDateFormat } from '@shelvio/web/shared/formatting';
import { provideI18n } from '@shelvio/web/shared/i18n';
import { addItemRoutes, itemRoutes } from './catalog.routes';

const dom: Collection = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e60', name: 'Dom', role: 'owner' };
const plyty: Collection = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e61',
  name: 'Płyty',
  role: 'owner',
};

const common = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e70',
  ownershipStatus: 'owned',
  priority: null,
  rating: null,
  consumed: false,
  purchase: { price: null, date: null },
  notes: null,
  collection: dom,
  externalIds: {},
  createdAt: '2026-12-04T10:00:00.000Z',
  updatedAt: '2026-12-04T10:00:00.000Z',
} as const;

const emptyBook = {
  subtitle: null,
  publisher: null,
  year: null,
  language: null,
  pageCount: null,
  series: null,
  volumeNumber: null,
  binding: null,
  isbn13: null,
};

const emptyVinyl = {
  label: null,
  catalogueNumber: null,
  country: null,
  year: null,
  originalYear: null,
  discCount: null,
  size: null,
  speed: null,
  releaseKind: null,
  reissue: false,
  formatNotes: null,
  barcode: null,
};

/** How long to wait for a lazily loaded page and its translations. */
const lazyPage = { timeout: 3000 };

describe('catalog', () => {
  // Compiles the lazily loaded pages once, outside the tests' time limits.
  beforeAll(() =>
    Promise.all([import('./add-item-page/add-item-page'), import('./item-page/item-page')]),
  );

  let harness: RouterTestingHarness;
  let api: HttpTestingController;
  let page: HarnessLoader;
  let overlay: HarnessLoader;

  beforeEach(async () => {
    // jsdom has neither; the form only uses them to follow and scroll to sections.
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    Element.prototype.scrollIntoView = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideI18n(),
        provideDateFormat(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          [
            { path: 'add', children: addItemRoutes },
            { path: 'items/:itemId', children: itemRoutes },
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    api = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    page = TestbedHarnessEnvironment.loader(harness.fixture);
    overlay = TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
  });

  afterEach(() => {
    api.verify();
    vi.unstubAllGlobals();
  });

  const root = () => harness.fixture.nativeElement as HTMLElement;
  const text = () => root().textContent?.replace(/\s+/g, ' ') ?? '';

  describe('"Dodaj pozycję"', () => {
    /** Opens the page at `url` and answers the collections "Do kolekcji" offers. */
    async function openAddItem(url: string) {
      const navigation = harness.navigateByUrl(url);
      await vi.waitFor(
        () => api.expectOne({ method: 'GET', url: '/api/collections' }).flush([dom, plyty]),
        lazyPage,
      );
      await navigation;
      await vi.waitFor(() => expect(root().querySelector('h1')).not.toBeNull(), lazyPage);
    }

    const input = async (label: string) =>
      (await page.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }))).getControl(
        MatInputHarness,
      ) as Promise<MatInputHarness>;
    const toggle = (text: string) => page.getHarness(MatButtonToggleHarness.with({ text }));

    /**
     * Presses "Zapisz" on the element itself: a harness click would wait for the app to settle,
     * which it does only once the API answers.
     */
    const save = () =>
      [...root().querySelectorAll('button')]
        .find((button) => button.textContent?.trim() === 'Zapisz')
        ?.click();

    /** Answers the POST that adds an item to `collection` and hands back what it sent. */
    async function answerCreate(collection: Collection, item: Item): Promise<CreateItemRequest> {
      let body: CreateItemRequest | undefined;
      await vi.waitFor(() => {
        const request = api.expectOne({
          method: 'POST',
          url: `/api/collections/${collection.id}/items`,
        });
        body = request.request.body as CreateItemRequest;
        request.flush(item);
      });
      return body as CreateItemRequest;
    }

    it('adds a book by hand, says where, and starts over with the type and collection kept', async () => {
      await openAddItem(`/add?collection=${dom.id}`);
      expect(await (await toggle('Książka')).isChecked()).toBe(true);
      expect(text()).toContain('Dom');

      await (await input('Tytuł')).setValue('  Solaris ');
      await (await input('Wydawca')).setValue('Wydawnictwo Literackie');
      await (await input('Rok')).setValue('2012');
      await (await input('ISBN')).setValue('83-7054-153-4');
      expect(text()).toContain('Zapisany jako ISBN-13: 978-83-7054-153-8');
      await (await page.getHarness(MatButtonToggleHarness.with({ text: 'Mam' }))).check();
      root().querySelector<HTMLButtonElement>('button[aria-label="4 gwiazdki"]')?.click();
      await (await input('Cena')).setValue('39,90');
      await (await input('Notatki')).setValue('Prezent');
      expect(text()).toContain('Niezapisane zmiany');

      save();
      const body = await answerCreate(dom, {
        ...common,
        itemType: 'book',
        title: 'Solaris',
        book: emptyBook,
      });

      expect(body).toEqual({
        itemType: 'book',
        title: 'Solaris',
        ownershipStatus: 'owned',
        priority: null,
        rating: 4,
        consumed: false,
        purchasePrice: { amountMinor: 3990, currency: 'PLN' },
        purchaseDate: null,
        notes: 'Prezent',
        book: {
          subtitle: null,
          publisher: 'Wydawnictwo Literackie',
          year: 2012,
          language: null,
          pageCount: null,
          series: null,
          volumeNumber: null,
          binding: null,
          isbn: '83-7054-153-4',
        },
      });
      const snackBar = await overlay.getHarness(MatSnackBarHarness);
      expect(await snackBar.getMessage()).toBe('Dodano do kolekcji Dom');
      expect(await snackBar.getActionDescription()).toBe('Zobacz');
      expect(await (await input('Tytuł')).getValue()).toBe('');
      expect(await (await toggle('Książka')).isChecked()).toBe(true);
      expect(text()).not.toContain('Niezapisane zmiany');

      // "Zobacz" settles only once the item it opens has been answered.
      const viewing = snackBar.dismissWithAction();
      await vi.waitFor(() =>
        api
          .expectOne(`/api/items/${common.id}`)
          .flush({ ...common, itemType: 'book', title: 'Solaris', book: emptyBook }),
      );
      await viewing;
      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(`/items/${common.id}`));
    });

    it('adds a vinyl record to the collection and type the context names', async () => {
      await openAddItem(`/add?collection=${plyty.id}&itemType=vinyl&ownershipStatus=wanted`);
      expect(await (await toggle('Winyl')).isChecked()).toBe(true);
      expect(await (await toggle('Chcę mieć')).isChecked()).toBe(true);
      expect(text()).toContain('Płyty');
      expect(text()).toContain('Cena i data zakupu zostaną zachowane');

      await (await input('Tytuł')).setValue('Astigmatic');
      await (await input('Liczba płyt')).setValue('1');
      await (await toggle('12″')).check();
      await (await toggle('33⅓')).check();
      await (await input('Kod kreskowy')).setValue('5 902 600 000 000');

      save();
      const body = await answerCreate(plyty, {
        ...common,
        collection: plyty,
        itemType: 'vinyl',
        title: 'Astigmatic',
        vinyl: emptyVinyl,
      });

      expect(body).toMatchObject({
        itemType: 'vinyl',
        title: 'Astigmatic',
        ownershipStatus: 'wanted',
        vinyl: { discCount: 1, size: '12', speed: '33', barcode: '5902600000000', reissue: false },
      });
      expect(await (await toggle('Winyl')).isChecked()).toBe(true);
      expect(await (await overlay.getHarness(MatSnackBarHarness)).getMessage()).toBe(
        'Dodano do kolekcji Płyty',
      );
    });

    it('sends nothing until the title is filled and each field holds what the API accepts', async () => {
      await openAddItem(`/add?collection=${dom.id}`);
      await (await input('Rok')).setValue('93');
      await (await input('ISBN')).setValue('83-7054-153-5');

      save();
      await harness.fixture.whenStable();

      api.expectNone({ method: 'POST' });
      expect(text()).toContain('Podaj tytuł');
      expect(text()).toContain('Podaj rok, np. 1993');
      expect(text()).toContain('Ten ISBN jest nieprawidłowy');
    });
  });

  describe('the item page', () => {
    /** The section under the heading `title`. */
    const section = (title: string) =>
      [...root().querySelectorAll('section')].find(
        (candidate) => candidate.querySelector('h2')?.textContent?.trim() === title,
      );

    /** "Szczegóły wydania" as label and value pairs. */
    const edition = () =>
      [...(section('Szczegóły wydania')?.querySelectorAll('dt') ?? [])].map((dt) => [
        dt.textContent?.trim(),
        dt.nextElementSibling?.textContent?.replace(/\s+/g, ' ').trim(),
      ]);

    async function openItem(item: Item) {
      const navigation = harness.navigateByUrl(`/items/${item.id}`);
      await vi.waitFor(() => api.expectOne(`/api/items/${item.id}`).flush(item), lazyPage);
      await navigation;
      // The page shows once the catalog scope's translations are in.
      await vi.waitFor(() => expect(root().querySelector('h1')).not.toBeNull(), lazyPage);
    }

    it('shows a book with only its filled fields, and the purchase card to its Owner', async () => {
      await openItem({
        ...common,
        itemType: 'book',
        title: 'Wiedźmin',
        rating: 5,
        consumed: true,
        purchase: { price: { amountMinor: 3990, currency: 'PLN' }, date: '2022-05-14' },
        notes: 'Pierwsze wydanie',
        book: {
          ...emptyBook,
          subtitle: 'Ostatnie życzenie',
          publisher: 'SuperNOWA',
          language: 'pl',
          series: 'Saga o wiedźminie',
          volumeNumber: '1',
          isbn13: '9788370541538',
        },
      });

      const breadcrumb = root().querySelector('nav.breadcrumb');
      expect(breadcrumb?.querySelector('a')?.getAttribute('href')).toBe(`/collections/${dom.id}`);
      expect(breadcrumb?.querySelector('[aria-current="page"]')?.textContent).toBe('Wiedźmin');
      expect(root().querySelector('h1')?.textContent).toBe('Wiedźmin');
      expect(text()).toContain('Ostatnie życzenie');
      expect(text()).toContain('Mam');
      expect(text()).toContain('Przeczytana');
      expect(text()).toContain('Dodano 04.12.2026');
      expect(root().querySelector('[aria-label="Ocena: 5 z 5"]')).not.toBeNull();
      expect(edition()).toEqual([
        ['Wydawca', 'SuperNOWA'],
        ['Język', 'polski'],
        ['Seria', 'Saga o wiedźminie, t. 1'],
        ['ISBN', '978-83-7054-153-8'],
      ]);
      const organisation = section('Organizacja i klasyfikacja');
      expect(organisation?.querySelector('a')?.getAttribute('href')).toBe(`/collections/${dom.id}`);
      expect(organisation?.textContent).toContain('Właściciel');
      expect(text()).toContain('Szczegóły zakupu');
      expect(text()).toContain('Prywatne');
      expect(text()).toMatch(/39,90\s*zł/);
      expect(text()).toContain('14.05.2022');
      expect(text()).toContain('Pierwsze wydanie');
    });

    it('shows a wanted record’s priority and its format in one line, without a purchase card', async () => {
      await openItem({
        ...common,
        ownershipStatus: 'wanted',
        priority: 'high',
        purchase: { price: { amountMinor: 9900, currency: 'PLN' }, date: null },
        itemType: 'vinyl',
        title: 'Astigmatic',
        vinyl: {
          ...emptyVinyl,
          label: 'Polskie Nagrania',
          country: 'PL',
          discCount: 2,
          size: '12',
          speed: '33',
          releaseKind: 'album',
          reissue: true,
          formatNotes: '180 g',
        },
      });

      expect(text()).toContain('Chcę mieć · wysoki');
      expect(text()).not.toContain('Szczegóły zakupu');
      expect(text()).not.toContain('Ocena');
      expect(edition()).toEqual([
        ['Wytwórnia', 'Polskie Nagrania'],
        ['Kraj', 'Polska'],
        ['Format', '2 × 12″, 33⅓ RPM, album, reedycja, 180 g'],
      ]);
    });
  });
});
