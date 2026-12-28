import {
  type HttpInterceptorFn,
  HttpResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Location } from '@angular/common';
import { Component, ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatButtonToggleHarness } from '@angular/material/button-toggle/testing';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { MatSnackBarHarness } from '@angular/material/snack-bar/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  type Candidate,
  type CandidateSearch,
  type Collection,
  type CreateItemRequest,
  type Creator,
  type Duplicate,
  type Genre,
  type Item,
  type OrganisationList,
  type SearchCandidatesRequest,
  type Tag,
  type UploadedPhoto,
  type UpdateItemRequest,
  Picture,
} from '@shelvio/shared/contracts';
import { of } from 'rxjs';
import { provideDateFormat, toIsoDate } from '@shelvio/web/shared/formatting';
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
  credits: [],
  genres: [],
  shelf: null,
  tags: [],
  cover: null,
  photo: null,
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

const tokarczuk: Creator = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e80',
  name: 'Olga Tokarczuk',
  sortName: 'Tokarczuk, Olga',
};

const fantasy: Genre = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e90',
  slug: 'fantasy',
  name: 'Fantasy',
};
const scienceFiction: Genre = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e91',
  slug: 'science-fiction',
  name: 'Science fiction',
};
const crime: Genre = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e92',
  slug: 'crime-thriller',
  name: 'Kryminał, sensacja, thriller',
};
/** The books' list as the API offers it, shortened. */
const bookGenres = [crime, scienceFiction, fantasy];

const salon = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4ea0', name: 'Salon' };
const bedroom = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4ea1', name: 'Sypialnia' };
const gift: Tag = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4eb0', name: 'prezent' };
const forSale: Tag = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4eb2', name: 'do-sprzedania' };
const favourite: Tag = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4eb1', name: 'ulubione' };
/** Dom's shelves and tags as the API lists them. */
const domShelves: OrganisationList = [
  { ...salon, itemCount: 2 },
  { ...bedroom, itemCount: 0 },
];
const domTags: OrganisationList = [
  { ...gift, itemCount: 1 },
  { ...favourite, itemCount: 0 },
];

/** What the app's `'**'` route shows: "Nie znaleziono". */
@Component({ selector: 'app-not-found', template: '' })
class NotFound {}

/** How long to wait for a lazily loaded page and its translations. */
const lazyPage = { timeout: 3000 };

const photo: Picture = {
  thumbUrl: 'https://images.test/photo-thumb.webp',
  largeUrl: 'https://images.test/photo-large.webp',
  width: 1200,
  height: 900,
};
const cover: Picture = {
  thumbUrl: 'https://images.test/cover-thumb.webp',
  largeUrl: 'https://images.test/cover-large.webp',
  width: 800,
  height: 1200,
};
const newPhoto: UploadedPhoto = {
  imageId: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4ea0',
  thumbUrl: 'https://images.test/new-thumb.webp',
  largeUrl: 'https://images.test/new-large.webp',
  width: 1200,
  height: 1600,
};

describe('catalog', () => {
  // Compiles the lazily loaded pages once, outside the tests' time limits.
  beforeAll(() =>
    Promise.all([
      import('./add-item-page/add-item-page'),
      import('./edit-item-page/edit-item-page'),
      import('./item-page/item-page'),
    ]),
  );

  let harness: RouterTestingHarness;
  let api: HttpTestingController;
  let page: HarnessLoader;
  let overlay: HarnessLoader;

  /** What the duplicate check answers, by the query it is asked, and the queries asked. */
  let duplicates: Readonly<Record<string, readonly Duplicate[]>>;
  let duplicateChecks: string[];
  /** Answers the duplicate check at once: it runs beside whatever a test is about. */
  const answerDuplicates: HttpInterceptorFn = (request, next) => {
    const [path, query] = request.urlWithParams.split('?');
    if (path !== '/api/duplicates') return next(request);
    duplicateChecks.push(query);
    return of(new HttpResponse({ status: 200, body: duplicates[query] ?? [] }));
  };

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
    duplicates = {};
    duplicateChecks = [];
    TestBed.configureTestingModule({
      providers: [
        provideI18n(),
        provideDateFormat(),
        provideHttpClient(withInterceptors([answerDuplicates])),
        provideHttpClientTesting(),
        provideRouter(
          [
            { path: 'add', children: addItemRoutes },
            { path: 'items/:itemId', children: itemRoutes },
            { path: 'collections/:collectionId', children: [] },
            { path: '404', component: NotFound },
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
    // The item page asks for the person's collections (where "Przenieś" may go); a test that
    // doesn't open it through `openItemAt` leaves that answer to here.
    for (const request of api.match({ method: 'GET', url: '/api/collections' })) {
      request.flush([dom, plyty]);
    }
    api.verify();
    vi.unstubAllGlobals();
  });

  const root = () => harness.fixture.nativeElement as HTMLElement;
  const text = () => root().textContent?.replace(/\s+/g, ' ') ?? '';

  /** The input or textarea the label `text` names. */
  const field = (text: string) => {
    const label = [...root().querySelectorAll('label')].find(
      (candidate) => candidate.textContent?.trim() === text,
    );
    return root().querySelector<HTMLInputElement>(`[id="${label?.getAttribute('for')}"]`);
  };

  /** Types `value` into the field the label `text` names, as a person would. */
  async function type(text: string, value: string) {
    const input = field(text);
    if (!input) throw new Error(`No field labelled "${text}"`);
    input.focus();
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    await harness.fixture.whenStable();
  }

  const toggle = (text: string) => page.getHarness(MatButtonToggleHarness.with({ text }));

  /**
   * Presses the button reading `label` on the element itself, on the page or in a dialog: a
   * harness click would wait for the app to settle, which it does only once the API answers.
   */
  function press(label: string) {
    const button = [...document.querySelectorAll<HTMLElement>('button, a')].find(
      (candidate) => candidate.textContent?.trim() === label,
    );
    if (!button) throw new Error(`No button "${label}"`);
    button.click();
  }

  const save = () => press('Zapisz');

  /** An item of the same edition the duplicate check finds in Dom. */
  const duplicateIn = (ownershipStatus: Duplicate['ownershipStatus']): Duplicate => ({
    itemId: common.id,
    title: 'Bieguni',
    collection: { id: dom.id, name: dom.name },
    ownershipStatus,
  });

  /** The duplicate notice's text and where its "Zobacz" leads, or `null` without one. */
  const duplicateNotice = () => {
    const notice = root().querySelector('app-duplicate-notice .notice span');
    return (
      notice && {
        text: notice.textContent?.replace(/\s+/g, ' ').trim(),
        href: notice.querySelector('a')?.getAttribute('href'),
      }
    );
  };

  /** The rows of "Twórcy", in order. */
  const creditRows = () => [...root().querySelectorAll<HTMLElement>('app-credit-row')];

  /**
   * Types `query` into the autocomplete of the row at `row`, answers the search (for the query
   * normalised as a name) with `found` and waits for the suggestions.
   */
  async function searchCreator(row: number, query: string, found: Creator[]) {
    const input = creditRows()[row]?.querySelector('input');
    if (!input) throw new Error(`No creator autocomplete in row ${row}`);
    input.focus();
    input.value = query;
    input.dispatchEvent(new Event('input'));
    await vi.waitFor(() =>
      api
        .expectOne(
          ({ url, params }) =>
            url === '/api/creators' && params.get('query') === query.replace(/\s+/g, ' ').trim(),
        )
        .flush(found),
    );
    await harness.fixture.whenStable();
  }

  /** The text of each option of the open autocomplete or select. */
  const options = () =>
    [...document.querySelectorAll<HTMLElement>('mat-option')].map((option) => ({
      option,
      text: option.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    }));

  /** Picks the open autocomplete's or select's option starting with `label`. */
  async function pick(label: string) {
    await vi.waitFor(() => {
      const found = options().find(({ text }) => text.startsWith(label));
      if (!found) throw new Error(`No option "${label}"`);
      found.option.click();
    });
    await harness.fixture.whenStable();
  }

  /** The role the row at `row` shows. */
  const roleOf = (row: number) =>
    creditRows()[row]?.querySelector('.mat-mdc-select-value')?.textContent?.trim();

  /** Chooses `role` in the role select of the row at `row`. */
  async function chooseRole(row: number, role: string) {
    creditRows()[row]?.querySelector<HTMLElement>('.mat-mdc-select-trigger')?.click();
    await pick(role);
  }

  /** The search input of "Gatunki". */
  const genreSearch = () => {
    const input = root().querySelector<HTMLInputElement>('app-genres-field input');
    if (!input) throw new Error('No genre search');
    return input;
  };

  /** Focuses "Gatunki", which asks for `itemType`'s list, and answers it with `genres`. */
  async function openGenres(itemType: string, genres: Genre[]) {
    genreSearch().focus();
    genreSearch().dispatchEvent(new Event('focus'));
    await vi.waitFor(() =>
      api
        .expectOne(
          ({ url, params }) => url === '/api/genres' && params.get('itemType') === itemType,
        )
        .flush(genres),
    );
    await harness.fixture.whenStable();
  }

  /** Types `query` into the genre search. */
  async function searchGenre(query: string) {
    genreSearch().value = query;
    genreSearch().dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();
  }

  /** The chosen genres' chips, in order. */
  const genreChips = () =>
    [...root().querySelectorAll('app-genres-field mat-chip-row')].map((chip) =>
      chip.textContent?.replace(/\s+/g, ' ').trim(),
    );

  /** The dialog on screen, once it is open. */
  const dialog = () => overlay.getHarness(MatDialogHarness);

  /**
   * The open dialog's title, read from the page: a harness would wait for the app to settle,
   * which it doesn't while the dialog holds up a navigation.
   */
  const dialogTitle = () =>
    document.querySelector('.mat-mdc-dialog-title')?.textContent?.trim() ?? null;

  /** Waits for "Odrzucić zmiany?". */
  const asksToDiscard = () => vi.waitFor(() => expect(dialogTitle()).toBe('Odrzucić zmiany?'));

  const tagSearch = () => {
    const input = root().querySelector<HTMLInputElement>('app-tags-field input');
    if (!input) throw new Error('No tag search');
    return input;
  };

  /** Focuses "Tagi", which asks for the collection's tags, and answers them. */
  async function openTags(tags: OrganisationList) {
    tagSearch().focus();
    tagSearch().dispatchEvent(new Event('focus'));
    await vi.waitFor(() =>
      api.expectOne({ method: 'GET', url: `/api/collections/${dom.id}/tags` }).flush(tags),
    );
    await harness.fixture.whenStable();
  }

  async function searchTag(query: string) {
    tagSearch().value = query;
    tagSearch().dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();
  }

  /** The texts of the open tag autocomplete's options. */
  const tagOptions = () =>
    [...document.querySelectorAll('.mat-mdc-autocomplete-panel mat-option')].map((option) =>
      option.textContent?.replace(/\s+/g, ' ').trim(),
    );

  const tagChips = () =>
    [...root().querySelectorAll('app-tags-field mat-chip-row')].map((chip) =>
      chip.textContent?.replace(/\s+/g, ' ').trim(),
    );

  /** Asks for the new tag `name` with "Utwórz tag", and hands back the POST to answer. */
  async function createTag(name: string) {
    await openTags(domTags);
    await searchTag(name);
    await pick('Utwórz tag');
    return api.expectOne({ method: 'POST', url: `/api/collections/${dom.id}/tags` });
  }

  /** Answers the list of tags, asked for again after a change. */
  const answerTags = (tags: OrganisationList) =>
    vi.waitFor(() =>
      api.expectOne({ method: 'GET', url: `/api/collections/${dom.id}/tags` }).flush(tags),
    );

  /** Whether "Zapisz" can be pressed. */
  const canSave = () =>
    root().querySelector<HTMLButtonElement>('app-save-bar button[type="submit"]')?.disabled ===
    false;

  const photoField = () => root().querySelector<HTMLElement>('app-photo-field');
  const photoShown = () =>
    photoField()?.querySelector<HTMLImageElement>('img[alt^="Zdjęcie"]')?.getAttribute('src');
  /** Chooses `file` in Zdjęcie's file picker, as "Wybierz plik" would. */
  function choosePhoto(file = new File(['jpeg'], 'solaris.jpg', { type: 'image/jpeg' })) {
    const input = photoField()?.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('No file picker in Zdjęcie');
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
  }
  /** Answers the upload `choosePhoto` started with `answer`. */
  const answerUpload = (answer: UploadedPhoto) =>
    vi.waitFor(() => api.expectOne({ method: 'POST', url: '/api/images/photos' }).flush(answer));

  /** Answers the item form's request for its collection's shelves. */
  const answerShelves = (collection: Collection, shelves: OrganisationList = []) =>
    vi.waitFor(
      () => api.expectOne(`/api/collections/${collection.id}/shelves`).flush(shelves),
      lazyPage,
    );

  /**
   * Answers the person's collections, which the item page asks for once (the store is the app's)
   * to know where "Przenieś" may go.
   */
  async function answerCollections(collections: Collection[]) {
    const request = api.match({ method: 'GET', url: '/api/collections' });
    request.forEach((call) => call.flush(collections));
    await harness.fixture.whenStable();
  }

  /**
   * Opens the item page or "Edytuj pozycję" at `url` and answers the item it asks for, and the
   * shelves of its collection for the form.
   */
  async function openItemAt(
    url: string,
    item: Item,
    shelves?: OrganisationList,
    collections: Collection[] = [dom, plyty],
  ) {
    const navigation = harness.navigateByUrl(url);
    await vi.waitFor(() => api.expectOne(`/api/items/${item.id}`).flush(item), lazyPage);
    await navigation;
    if (url.endsWith('/edit')) {
      await answerShelves(item.collection, shelves);
      await formFilledIn();
    }
    // The page shows once the catalog scope's translations are in, and its heading is filled in a
    // change detection after that: on a slow machine the `h1` is there before its text.
    await vi.waitFor(
      () => expect(root().querySelector('h1')?.textContent?.trim()).toBeTruthy(),
      lazyPage,
    );
    if (!url.endsWith('/edit')) await answerCollections(collections);
  }

  /**
   * Waits for the whole item form: each part has its own translations and fills its labels in its
   * own change detection, and the type's own fields come last, through their outlet.
   */
  async function formFilledIn() {
    await vi.waitFor(() => {
      expect(root().querySelector('#section-details input')).not.toBeNull();
      const labels = [...root().querySelectorAll('label')].map((label) =>
        label.textContent?.trim(),
      );
      expect(labels).not.toContain('');
    }, lazyPage);
  }

  /** Waits for the router to land on `url`. */
  async function landsOn(url: string) {
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(url));
  }

  describe('"Dodaj pozycję"', () => {
    /** Opens the page at `url` on Szukaj and answers the collections "Do kolekcji" offers. */
    async function openSearch(url: string, shelves?: OrganisationList) {
      const navigation = harness.navigateByUrl(url);
      await vi.waitFor(
        () => api.expectOne({ method: 'GET', url: '/api/collections' }).flush([dom, plyty]),
        lazyPage,
      );
      await navigation;
      await answerShelves(url.includes(plyty.id) ? plyty : dom, shelves);
      await vi.waitFor(() => expect(text()).toContain('Wpisz kod z okładki'), lazyPage);
    }

    /** Opens the page at `url` and its Ręcznie tab, with the empty item form. */
    async function openAddItem(url: string, shelves?: OrganisationList) {
      await openSearch(url, shelves);
      press('Ręcznie');
      await formFilledIn();
    }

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

      await type('Tytuł', '  Solaris ');
      await type('Wydawca', 'Wydawnictwo Literackie');
      await type('Rok', '2012');
      await type('ISBN', '83-7054-153-4');
      expect(text()).toContain('Zapisany jako ISBN-13: 978-83-7054-153-8');
      await (await page.getHarness(MatButtonToggleHarness.with({ text: 'Mam' }))).check();
      root().querySelector<HTMLButtonElement>('button[aria-label="4 gwiazdki"]')?.click();
      await type('Cena', '39,90');
      await type('Notatki', 'Prezent');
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
        credits: [],
        genreIds: [],
        shelfId: null,
        tagIds: [],
        photoImageId: null,
        fromCandidate: null,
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
      expect(field('Tytuł')?.value).toBe('');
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

      await type('Tytuł', 'Astigmatic');
      await type('Liczba płyt', '1');
      await (await toggle('12″')).check();
      await (await toggle('33⅓')).check();
      await type('Kod kreskowy', '5 902 600 000 000');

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

    it('says when the person has the book, once its ISBN is valid, and no longer once it goes', async () => {
      duplicates = { 'isbn13=9788370541538': [duplicateIn('owned')] };
      await openAddItem(`/add?collection=${dom.id}`);

      await type('ISBN', '83-7054-153');
      expect(duplicateChecks).toEqual([]);
      await type('ISBN', '83-7054-153-4');
      expect(duplicateNotice()).toEqual({
        text: 'Masz już tę pozycję w kolekcji Dom Zobacz',
        href: `/items/${common.id}`,
      });

      // The ISBN typed for a book says nothing about a record.
      await (await toggle('Winyl')).check();
      expect(duplicateNotice()).toBeNull();
      await (await toggle('Książka')).check();
      expect(duplicateNotice()).not.toBeNull();

      await type('ISBN', '');
      expect(duplicateNotice()).toBeNull();
      // Asked once more after the switch, never for a part of an ISBN.
      expect(new Set(duplicateChecks)).toEqual(new Set(['isbn13=9788370541538']));
    });

    it('numbers the sections in the index and ticks each one filled in without errors', async () => {
      await openAddItem(`/add?collection=${dom.id}`);
      const index = () =>
        [...root().querySelectorAll('nav.index li button')].map((button) => [
          button.textContent?.replace(/\s+/g, ' ').trim(),
          !!button.querySelector('.done'),
        ]);
      expect(index()).toEqual([
        ['1. Podstawowe', false],
        ['2. Twórcy', false],
        ['3. Szczegóły', false],
        ['4. Status i ocena', true],
        ['5. Zakup', false],
        ['6. Organizacja', false],
        ['7. Zdjęcie', false],
        ['8. Notatki', false],
      ]);

      await type('Tytuł', 'Solaris');
      await type('Rok', '93');
      await type('Cena', '39,90');

      await vi.waitFor(() =>
        expect(index().map(([, done]) => done)).toEqual([
          true,
          false,
          false,
          true,
          true,
          false,
          false,
          false,
        ]),
      );
      await type('Rok', '1993');
      await vi.waitFor(() => expect(index()[2]).toEqual(['3. Szczegóły', true]));
    });

    it('counts choosing stars as an unsaved change', async () => {
      await openAddItem(`/add?collection=${dom.id}`);
      expect(text()).not.toContain('Niezapisane zmiany');

      root().querySelector<HTMLButtonElement>('button[aria-label="2 gwiazdki"]')?.click();

      await vi.waitFor(() => expect(text()).toContain('Niezapisane zmiany'));
    });

    it('asks before leaving with unsaved changes', async () => {
      await openAddItem(`/add?collection=${dom.id}`);
      await type('Tytuł', 'Solaris');

      const leaving = TestBed.inject(Router).navigateByUrl(`/collections/${dom.id}`);
      await asksToDiscard();
      press('Zostań');

      expect(await leaving).toBe(false);
      expect(TestBed.inject(Router).url).toBe(`/add?collection=${dom.id}`);
      expect(field('Tytuł')?.value).toBe('Solaris');
    });

    it('sends nothing until the title is filled and each field holds what the API accepts', async () => {
      await openAddItem(`/add?collection=${dom.id}`);
      await type('Rok', '93');
      await type('ISBN', '83-7054-153-5');

      save();
      await harness.fixture.whenStable();

      api.expectNone({ method: 'POST' });
      expect(text()).toContain('Podaj tytuł');
      expect(text()).toContain('Podaj rok, np. 1993');
      expect(text()).toContain('Ten ISBN jest nieprawidłowy');
    });

    describe('Zdjęcie', () => {
      it('uploads a chosen photo at once, holds saving until it is there, and sends its id', async () => {
        await openAddItem(`/add?collection=${dom.id}`);
        await type('Tytuł', 'Solaris');
        expect(photoField()?.textContent).toContain('JPEG, PNG lub WebP, do 10 MB');
        expect(photoField()?.textContent).not.toContain('Okładka');

        choosePhoto();
        await vi.waitFor(() =>
          expect(photoField()?.querySelector('mat-progress-bar')).not.toBeNull(),
        );
        save();
        await harness.fixture.whenStable();
        api.expectNone({ method: 'POST', url: `/api/collections/${dom.id}/items` });
        expect(text()).toContain('Poczekaj, aż zdjęcie się wyśle');

        await answerUpload(newPhoto);
        await vi.waitFor(() => expect(photoShown()).toBe(newPhoto.thumbUrl));
        expect(photoField()?.querySelector('mat-progress-bar')).toBeNull();
        expect(text()).not.toContain('Poczekaj, aż zdjęcie się wyśle');
        save();
        const body = await answerCreate(dom, {
          ...common,
          itemType: 'book',
          title: 'Solaris',
          photo: Picture.parse(newPhoto),
          book: emptyBook,
        });

        expect(body.photoImageId).toBe(newPhoto.imageId);
      });

      it('says why a file was refused and keeps the slot as it was', async () => {
        await openAddItem(`/add?collection=${dom.id}`);

        choosePhoto(new File(['gif'], 'anim.gif', { type: 'image/gif' }));
        await vi.waitFor(() =>
          api.expectOne({ method: 'POST', url: '/api/images/photos' }).flush(
            {
              type: 'about:blank',
              title: 'Bad Request',
              status: 400,
              code: 'image.unsupportedType',
              params: {},
            },
            { status: 400, statusText: 'Bad Request' },
          ),
        );

        await vi.waitFor(() =>
          expect(photoField()?.querySelector('[role="alert"]')?.textContent).toBe(
            'Ten plik nie jest zdjęciem w formacie JPEG, PNG ani WebP.',
          ),
        );
        expect(photoShown()).toBeUndefined();
        expect(photoField()?.querySelector('mat-progress-bar')).toBeNull();
      });
    });

    describe('Twórcy', () => {
      it('credits an existing creator and a new one with a suggested sort name', async () => {
        await openAddItem(`/add?collection=${dom.id}`);
        await type('Tytuł', 'Bieguni');

        press('Dodaj twórcę');
        await harness.fixture.whenStable();
        await searchCreator(0, 'tokarczuk', [tokarczuk]);
        await pick('Olga Tokarczuk');
        expect(creditRows()[0].querySelector('input')).toBeNull();
        expect(creditRows()[0].textContent).toContain('Olga Tokarczuk');

        press('Dodaj twórcę');
        await harness.fixture.whenStable();
        await searchCreator(1, '  Jennifer   Croft', []);
        await pick('Utwórz „Jennifer Croft”');
        expect(creditRows()[1].textContent).toContain('nowy');
        expect(field('Nazwa do sortowania')?.value).toBe('Croft, Jennifer');
        await type('Nazwa do sortowania', 'Croft, J.');
        await chooseRole(1, 'tłumacz');
        expect(roleOf(0)).toBe('autor');

        save();
        const body = await answerCreate(dom, {
          ...common,
          itemType: 'book',
          title: 'Bieguni',
          book: emptyBook,
        });

        expect(body.credits).toEqual([
          { creatorId: tokarczuk.id, role: 'author' },
          { newCreator: { name: 'Jennifer Croft', sortName: 'Croft, J.' }, role: 'translator' },
        ]);
        await vi.waitFor(() => expect(creditRows()).toEqual([]));
      });

      it('leaves a chosen creator out of the other rows’ suggestions', async () => {
        await openAddItem(`/add?collection=${dom.id}`);
        press('Dodaj twórcę');
        await harness.fixture.whenStable();
        await searchCreator(0, 'olga', [tokarczuk]);
        await pick('Olga Tokarczuk');

        press('Dodaj twórcę');
        await harness.fixture.whenStable();
        await searchCreator(1, 'olga', [tokarczuk]);

        expect(options().map(({ text }) => text)).toEqual(['Utwórz „olga”']);
      });

      it('makes a role the new type doesn’t credit its first role when the type switches', async () => {
        await openAddItem(`/add?collection=${dom.id}`);
        await type('Tytuł', 'Astigmatic');
        press('Dodaj twórcę');
        await harness.fixture.whenStable();
        await searchCreator(0, 'Krzysztof Komeda', []);
        await pick('Utwórz „Krzysztof Komeda”');
        await chooseRole(0, 'tłumacz');

        await (await toggle('Winyl')).check();

        expect(roleOf(0)).toBe('wykonawca');
        save();
        const body = await answerCreate(dom, {
          ...common,
          itemType: 'vinyl',
          title: 'Astigmatic',
          vinyl: emptyVinyl,
        });
        expect(body.credits).toEqual([
          {
            newCreator: { name: 'Krzysztof Komeda', sortName: 'Komeda, Krzysztof' },
            role: 'artist',
          },
        ]);
      });

      it('sends nothing while typed text names no creator yet', async () => {
        await openAddItem(`/add?collection=${dom.id}`);
        await type('Tytuł', 'Bieguni');
        press('Dodaj twórcę');
        await harness.fixture.whenStable();
        await searchCreator(0, 'Tokarczuk', []);

        save();
        await harness.fixture.whenStable();

        api.expectNone({ method: 'POST' });
        expect(text()).toContain('Wybierz twórcę z listy albo utwórz nowego');
      });
    });

    describe('Gatunki', () => {
      it('picks genres from the type’s list, searching without diacritics, and sends their ids', async () => {
        await openAddItem(`/add?collection=${dom.id}`);
        await type('Tytuł', 'Solaris');

        await openGenres('book', bookGenres);
        expect(options().map(({ text }) => text)).toEqual([
          'Kryminał, sensacja, thriller',
          'Science fiction',
          'Fantasy',
        ]);
        await searchGenre('kryminal');
        expect(options().map(({ text }) => text)).toEqual(['Kryminał, sensacja, thriller']);
        await pick('Kryminał');
        expect(genreSearch().value).toBe('');
        await searchGenre('fi');
        expect(options().map(({ text }) => text)).toEqual(['Science fiction']);
        await pick('Science fiction');

        expect(genreChips()).toEqual(['Kryminał, sensacja, thriller', 'Science fiction']);
        expect(root().querySelector('nav.index li:nth-child(6) .done')).not.toBeNull();
        save();
        const body = await answerCreate(dom, {
          ...common,
          itemType: 'book',
          title: 'Solaris',
          book: emptyBook,
        });
        expect(body.genreIds).toEqual([crime.id, scienceFiction.id]);
      });

      it('leaves chosen genres out of the list and puts a removed one back', async () => {
        await openAddItem(`/add?collection=${dom.id}`);
        await openGenres('book', bookGenres);
        await pick('Fantasy');
        await searchGenre('');
        expect(options().map(({ text }) => text)).not.toContain('Fantasy');

        root()
          .querySelector<HTMLButtonElement>('button[aria-label="Usuń gatunek Fantasy"]')
          ?.click();
        await harness.fixture.whenStable();

        expect(genreChips()).toEqual([]);
        await searchGenre('fan');
        expect(options().map(({ text }) => text)).toEqual(['Fantasy']);
      });

      it('clears the genres when the type switches, and offers the new type’s list', async () => {
        await openAddItem(`/add?collection=${dom.id}`);
        await type('Tytuł', 'Astigmatic');
        await openGenres('book', bookGenres);
        await pick('Fantasy');

        // On the element itself: a harness would wait for the new type's list, still unanswered.
        press('Winyl');

        await vi.waitFor(() => expect(genreChips()).toEqual([]));
        await vi.waitFor(() =>
          api
            .expectOne(
              ({ url, params }) => url === '/api/genres' && params.get('itemType') === 'vinyl',
            )
            .flush([{ id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e93', slug: 'jazz', name: 'Jazz' }]),
        );
        await searchGenre('ja');
        expect(options().map(({ text }) => text)).toEqual(['Jazz']);
        save();
        const body = await answerCreate(dom, {
          ...common,
          itemType: 'vinyl',
          title: 'Astigmatic',
          vinyl: emptyVinyl,
        });
        expect(body.genreIds).toEqual([]);
      });
    });

    describe('Półka i Tagi', () => {
      /** The shelf the "Półka" select shows. */
      const shelfShown = () =>
        root().querySelector('app-shelf-field .mat-mdc-select-value')?.textContent?.trim();

      async function chooseShelf(label: string) {
        root().querySelector<HTMLElement>('app-shelf-field .mat-mdc-select-trigger')?.click();
        await pick(label);
      }

      it('puts the item on a shelf, picks a tag, creates one, and sends their ids', async () => {
        await openAddItem(`/add?collection=${dom.id}`, domShelves);
        expect(shelfShown()).toBe('Bez półki');

        await chooseShelf('Sypialnia');
        expect(shelfShown()).toBe('Sypialnia');
        await openTags(domTags);
        await searchTag('ULU');
        expect(tagOptions()).toEqual(['ulubione', 'Utwórz tag „ULU”']);
        await pick('ulubione');
        await searchTag('do-sprzedania');
        expect(tagOptions()).toEqual(['Utwórz tag „do-sprzedania”']);
        await pick('Utwórz tag');
        const created = api.expectOne({ method: 'POST', url: `/api/collections/${dom.id}/tags` });
        expect(created.request.body).toEqual({ name: 'do-sprzedania' });
        created.flush(forSale);
        await vi.waitFor(() =>
          api
            .expectOne({ method: 'GET', url: `/api/collections/${dom.id}/tags` })
            .flush([...domTags, { ...forSale, itemCount: 0 }]),
        );
        await vi.waitFor(() => expect(tagChips()).toEqual(['ulubione', 'do-sprzedania']));
        // A name the collection has, whatever its case, offers no "Utwórz tag".
        await searchTag('Prezent');
        expect(tagOptions()).toEqual(['prezent']);
        await searchTag('');

        await type('Tytuł', 'Bieguni');
        save();
        const body = await answerCreate(dom, {
          ...common,
          itemType: 'book',
          title: 'Bieguni',
          book: emptyBook,
        });
        expect(body).toMatchObject({ shelfId: bedroom.id, tagIds: [favourite.id, forSale.id] });
      });

      it('saves only once a tag being created is on the item', async () => {
        await openAddItem(`/add?collection=${dom.id}`, domShelves);
        await type('Tytuł', 'Bieguni');
        const created = await createTag('do-sprzedania');

        save();
        await vi.waitFor(() => expect(canSave()).toBe(false));
        api.expectNone({ method: 'POST', url: `/api/collections/${dom.id}/items` });

        created.flush(forSale);
        await answerTags(domTags);
        const body = await answerCreate(dom, {
          ...common,
          itemType: 'book',
          title: 'Bieguni',
          book: emptyBook,
        });
        expect(body.tagIds).toEqual([forSale.id]);
      });

      it('does not save when the tag could not be created, and reports why', async () => {
        const handleError = vi
          .spyOn(TestBed.inject(ErrorHandler), 'handleError')
          .mockImplementation(() => undefined);
        await openAddItem(`/add?collection=${dom.id}`, domShelves);
        await type('Tytuł', 'Bieguni');
        const created = await createTag('do-sprzedania');
        save();
        await vi.waitFor(() => expect(canSave()).toBe(false));

        created.flush(null, { status: 500, statusText: 'Server Error' });

        await vi.waitFor(() => expect(canSave()).toBe(true));
        api.expectNone({ method: 'POST', url: `/api/collections/${dom.id}/items` });
        expect(handleError).toHaveBeenCalledOnce();
        expect(handleError.mock.calls[0][0]).toMatchObject({ status: 500 });
        expect(field('Tytuł')?.value).toBe('Bieguni');
      });

      it('says when someone else added the tag meanwhile, and offers theirs', async () => {
        await openAddItem(`/add?collection=${dom.id}`, domShelves);
        await type('Tytuł', 'Bieguni');
        const created = await createTag('do-sprzedania');
        save();
        await vi.waitFor(() => expect(canSave()).toBe(false));

        created.flush(
          {
            type: 'about:blank',
            title: 'Conflict',
            status: 409,
            code: 'tag.nameTaken',
            params: { field: 'name' },
          },
          { status: 409, statusText: 'Conflict' },
        );
        await answerTags([...domTags, { ...forSale, itemCount: 1 }]);

        await vi.waitFor(() => expect(canSave()).toBe(true));
        api.expectNone({ method: 'POST', url: `/api/collections/${dom.id}/items` });
        const refusal = () => root().querySelector('app-tags-field [role="alert"]')?.textContent;
        expect(refusal()).toBe('Tag o tej nazwie już istnieje w tej kolekcji.');
        await searchTag('do-s');
        await pick('do-sprzedania');
        expect(tagChips()).toEqual(['do-sprzedania']);
        expect(refusal()).toBeUndefined();
      });

      it('does not save after leaving the form while the tag was being created', async () => {
        await openAddItem(`/add?collection=${dom.id}`, domShelves);
        await type('Tytuł', 'Bieguni');
        const created = await createTag('do-sprzedania');
        save();
        await vi.waitFor(() => expect(canSave()).toBe(false));

        press('Szukaj');
        await vi.waitFor(() => expect(root().querySelector('app-tags-field')).toBeNull());
        created.flush(forSale);
        await answerTags(domTags);

        await harness.fixture.whenStable();
        api.expectNone({ method: 'POST', url: `/api/collections/${dom.id}/items` });
      });

      it('adds a shelf with "+ Nowa półka" and chooses it, telling a taken name', async () => {
        await openAddItem(`/add?collection=${dom.id}`, domShelves);

        await chooseShelf('Nowa półka');
        await vi.waitFor(() => expect(dialogTitle()).toBe('Nowa półka'));
        expect(shelfShown()).toBe('Bez półki');
        const name = document.querySelector<HTMLInputElement>('app-new-shelf-dialog input');
        if (!name) throw new Error('No shelf name');
        const typeName = async (value: string) => {
          name.value = value;
          name.dispatchEvent(new Event('input'));
          await harness.fixture.whenStable();
        };
        await typeName('salon');
        press('Utwórz');
        await vi.waitFor(() =>
          api.expectOne({ method: 'POST', url: `/api/collections/${dom.id}/shelves` }).flush(
            {
              type: 'about:blank',
              title: 'Conflict',
              status: 409,
              code: 'shelf.nameTaken',
              params: { field: 'name' },
            },
            { status: 409, statusText: 'Conflict' },
          ),
        );
        await vi.waitFor(() =>
          expect(document.body.textContent).toContain(
            'Półka o tej nazwie już istnieje w tej kolekcji.',
          ),
        );

        await typeName('Przedpokój');
        press('Utwórz');
        const hall = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4ea2', name: 'Przedpokój' };
        await vi.waitFor(() => {
          const request = api.expectOne({
            method: 'POST',
            url: `/api/collections/${dom.id}/shelves`,
          });
          expect(request.request.body).toEqual({ name: 'Przedpokój' });
          request.flush(hall);
        });
        await answerShelves(dom, [...domShelves, { ...hall, itemCount: 0 }]);

        await vi.waitFor(() => expect(dialogTitle()).toBeNull());
        await vi.waitFor(() => expect(shelfShown()).toBe('Przedpokój'));
        expect(text()).toContain('Niezapisane zmiany');
      });

      it('starts on the shelf the context names, and clears it when the collection changes', async () => {
        await openAddItem(`/add?collection=${dom.id}&shelf=${salon.id}`, domShelves);
        await vi.waitFor(() => expect(shelfShown()).toBe('Salon'));

        root().querySelector<HTMLElement>('header mat-select .mat-mdc-select-trigger')?.click();
        // Not `pick`: the page settles only once Płyty's shelves are answered.
        await vi.waitFor(() =>
          options()
            .find(({ text }) => text === 'Płyty')
            ?.option.click(),
        );
        await answerShelves(plyty);

        await vi.waitFor(() => expect(shelfShown()).toBe('Bez półki'));
      });
    });

    describe('Szukaj', () => {
      const bieguni = (recordId: string, year: number, detail: 'summary' | 'full'): Candidate => ({
        ref: `bn:${recordId}`,
        source: 'bn',
        detail,
        itemType: 'book',
        title: 'Bieguni',
        creators: [
          { name: 'Olga Tokarczuk', sortName: 'Tokarczuk, Olga', role: 'author', sourceKey: null },
        ],
        externalIds: { bn: { recordId } },
        suggestedGenres: [],
        book: {
          ...emptyBook,
          publisher: 'Wydawnictwo Literackie',
          year,
          isbn13: '9788308039441',
          ...(detail === 'full' ? { pageCount: 452, language: 'pl' } : {}),
        },
      });

      const astigmatic: Candidate = {
        ref: 'discogs:1563251',
        source: 'discogs',
        detail: 'summary',
        itemType: 'vinyl',
        title: 'Astigmatic',
        creators: [
          {
            name: 'Krzysztof Komeda Quintet',
            sortName: null,
            role: 'artist',
            sourceKey: '1048123',
          },
        ],
        externalIds: { discogs: { releaseId: 1563251, masterId: null } },
        suggestedGenres: [],
        discogsReleaseUrl: 'https://www.discogs.com/release/1563251',
        vinyl: {
          ...emptyVinyl,
          label: 'Polskie Nagrania Muza',
          catalogueNumber: 'XL 0298',
          country: 'PL',
          year: 1966,
          size: '12',
          speed: '33',
        },
      };

      const searchInput = () => root().querySelector<HTMLInputElement>('app-search-panel input');

      /** Types `typed` into Szukaj's input and presses Enter (submits its form). */
      function searchFor(typed: string) {
        const input = searchInput();
        if (!input) throw new Error('No Szukaj input');
        input.value = typed;
        input.dispatchEvent(new Event('input'));
        input.form?.requestSubmit();
      }

      /**
       * Answers the search with `answer`, then the preview's request for the first candidate, which
       * it shows until another is chosen, with `first` (the summary by default); hands back what
       * was asked.
       */
      async function answerSearch(
        answer: CandidateSearch,
        first: Candidate | undefined = answer.candidates[0],
      ): Promise<SearchCandidatesRequest> {
        let body: SearchCandidatesRequest | undefined;
        await vi.waitFor(() => {
          const request = api.expectOne({ method: 'POST', url: '/api/lookups/search' });
          body = request.request.body as SearchCandidatesRequest;
          request.flush(answer);
        });
        if (first) {
          harness.fixture.detectChanges();
          await answerCandidate(first);
        }
        await harness.fixture.whenStable();
        return body as SearchCandidatesRequest;
      }

      /** Answers the full candidate the preview asks for. */
      async function answerCandidate(candidate: Candidate) {
        await vi.waitFor(() =>
          api
            .expectOne(`/api/lookups/candidates/${encodeURIComponent(candidate.ref)}`)
            .flush(candidate),
        );
        await harness.fixture.whenStable();
      }

      /** The candidate rows' text and attribution (the placeholder picture left out), one string each. */
      const rows = () =>
        [...root().querySelectorAll('app-search-panel li')].map((row) =>
          [...row.querySelectorAll('.text, .attribution')]
            .map((part) => part.textContent)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim(),
        );

      const preview = () => root().querySelector<HTMLElement>('app-candidate-preview');

      /** Clicks the candidate row titled `title`, the `index`th of them. */
      function choose(title: string, index = 0) {
        const buttons = [...root().querySelectorAll<HTMLElement>('button.candidate')].filter(
          (button) => button.querySelector('.title')?.textContent?.trim() === title,
        );
        buttons[index]?.click();
      }

      it('opens on Szukaj with the tabs Szukaj and Ręcznie', async () => {
        await openSearch(`/add?collection=${dom.id}`);
        const tabs = [...root().querySelectorAll('[role="tab"]')].map((tab) => [
          tab.textContent?.trim(),
          tab.getAttribute('aria-selected'),
        ]);
        expect(tabs).toEqual([
          ['Szukaj', 'true'],
          ['Ręcznie', 'false'],
        ]);
        expect(await (await toggle('Książka')).isChecked()).toBe(true);
      });

      it('finds both printings of an ISBN and saves the one chosen, with its source', async () => {
        await openSearch(`/add?collection=${dom.id}`);
        searchFor('978-83-08-03944-1');
        const asked = await answerSearch({
          candidates: [
            bieguni('b0000004302511', 2007, 'summary'),
            bieguni('b0000007744120', 2018, 'summary'),
          ],
          sources: [{ source: 'bn', status: 'hit' }],
        });
        expect(asked).toEqual({ itemType: 'book', code: '978-83-08-03944-1' });
        expect(text()).toContain('Znaleziono 2 wyniki');
        expect(rows()).toEqual([
          'Bieguni 2007 Biblioteka Narodowa Olga Tokarczuk Wydawnictwo Literackie',
          'Bieguni 2018 Biblioteka Narodowa Olga Tokarczuk Wydawnictwo Literackie',
        ]);

        // Beside the list the preview always shows one: the first, until another is chosen.
        expect(preview()?.textContent).toContain('2007');
        expect(preview()?.textContent).toContain('Olga Tokarczuk · autor');

        choose('Bieguni', 1);
        harness.fixture.detectChanges();
        await answerCandidate(bieguni('b0000007744120', 2018, 'full'));
        expect(preview()?.textContent).toContain('2018');
        expect(preview()?.textContent).toContain('452');

        await (await toggle('Chcę mieć')).check();
        press('Zapisz');
        const body = await answerCreate(dom, {
          ...common,
          credits: [],
          genres: [],
          tags: [],
          itemType: 'book',
          title: 'Bieguni',
          book: emptyBook,
        });
        expect(body).toMatchObject({
          itemType: 'book',
          title: 'Bieguni',
          ownershipStatus: 'wanted',
          fromCandidate: 'bn:b0000007744120',
          credits: [
            {
              candidateCreator: {
                name: 'Olga Tokarczuk',
                sortName: 'Tokarczuk, Olga',
                sourceKey: null,
              },
              role: 'author',
            },
          ],
          book: { year: 2018, pageCount: 452, isbn: '9788308039441' },
        });
        expect(await (await overlay.getHarness(MatSnackBarHarness)).getMessage()).toBe(
          'Dodano do kolekcji Dom',
        );
        expect(searchInput()?.value).toBe('');
        expect(preview()).toBeNull();
        expect(text()).toContain('Wpisz kod z okładki');
      });

      it('refuses a book code that is not an ISBN without asking the sources', async () => {
        await openSearch(`/add?collection=${dom.id}`);
        searchFor('978-83-08-03944-2');
        await harness.fixture.whenStable();
        expect(text()).toContain('Ten ISBN jest nieprawidłowy. Sprawdź cyfry.');
        api.expectNone('/api/lookups/search');
      });

      it('preselects Winyl from the context and shows pressings with Discogs credited', async () => {
        await openSearch(`/add?collection=${plyty.id}&itemType=vinyl`);
        expect(await (await toggle('Winyl')).isChecked()).toBe(true);
        searchFor('Komeda Astigmatic');
        const asked = await answerSearch({
          candidates: [astigmatic],
          sources: [{ source: 'discogs', status: 'hit' }],
        });
        expect(asked).toEqual({ itemType: 'vinyl', query: 'Komeda Astigmatic' });
        expect(text()).toContain('Znaleziono 1 wynik');
        expect(rows()).toEqual([
          'Astigmatic 1966 Discogs Krzysztof Komeda Quintet Polskie Nagrania Muza · XL 0298 · Polska Data provided by Discogs.',
        ]);
        const attribution = root().querySelector('app-search-panel a.attribution');
        expect(attribution?.getAttribute('href')).toBe('https://www.discogs.com/release/1563251');
      });

      it('offers "Dodaj ręcznie" keeping the type and the code searched when nothing is found', async () => {
        await openSearch(`/add?collection=${plyty.id}&itemType=vinyl`);
        searchFor('5900000000017');
        await answerSearch({
          candidates: [],
          sources: [
            { source: 'discogs', status: 'miss' },
            { source: 'musicbrainz', status: 'miss' },
          ],
        });
        expect(text()).toContain('Nie znaleźliśmy tej pozycji');
        expect(text()).not.toContain('Spróbuj ponownie');

        // Typ and the input changed since, without searching: what was searched still counts.
        await (await toggle('Książka')).check();
        const input = searchInput();
        if (input) {
          input.value = 'Coś innego';
          input.dispatchEvent(new Event('input'));
        }
        await harness.fixture.whenStable();
        press('Dodaj ręcznie');
        await formFilledIn();
        expect(await (await toggle('Winyl')).isChecked()).toBe(true);
        expect(field('Kod kreskowy')?.value).toBe('5900000000017');
      });

      it('says the search is unavailable when no source could answer, and tries again', async () => {
        await openSearch(`/add?collection=${dom.id}`);
        searchFor('awaria');
        await answerSearch({
          candidates: [],
          sources: [
            { source: 'bn', status: 'failed' },
            { source: 'openlibrary', status: 'failed' },
          ],
        });
        expect(text()).toContain('Wyszukiwanie jest chwilowo niedostępne');

        press('Spróbuj ponownie');
        await answerSearch({
          candidates: [bieguni('b0000004302511', 2007, 'summary')],
          sources: [{ source: 'bn', status: 'hit' }],
        });
        expect(text()).toContain('Znaleziono 1 wynik');

        press('Ręcznie');
        await formFilledIn();
        press('Szukaj');
        await harness.fixture.whenStable();
        expect(searchInput()?.value).toBe('awaria');
      });

      it('asks the person to wait when they searched too often', async () => {
        await openSearch(`/add?collection=${dom.id}`);
        searchFor('Bieguni');
        await vi.waitFor(() =>
          api.expectOne({ method: 'POST', url: '/api/lookups/search' }).flush(
            {
              type: 'about:blank',
              title: 'Too Many Requests',
              status: 429,
              code: 'lookup.tooManySearches',
              params: {},
            },
            { status: 429, statusText: 'Too Many Requests' },
          ),
        );
        await harness.fixture.whenStable();

        expect(text()).toContain('Zbyt wiele wyszukiwań, spróbuj za chwilę.');
        expect(text()).not.toContain('Wyszukiwanie jest chwilowo niedostępne');
      });

      it('opens the full form from the preview, and "Anuluj" goes back to it', async () => {
        await openSearch(`/add?collection=${dom.id}`);
        searchFor('Bieguni');
        await answerSearch(
          {
            candidates: [bieguni('b0000004302511', 2007, 'summary')],
            sources: [{ source: 'bn', status: 'hit' }],
          },
          bieguni('b0000004302511', 2007, 'full'),
        );

        press('Edytuj szczegóły');
        await formFilledIn();
        expect(field('Tytuł')?.value).toBe('Bieguni');
        expect(field('Liczba stron')?.value).toBe('452');
        expect(root().querySelector('[role="tablist"]')).toBeNull();

        press('Anuluj');
        await harness.fixture.whenStable();
        expect(preview()?.textContent).toContain('Bieguni');
        expect(searchInput()?.value).toBe('Bieguni');

        press('Edytuj szczegóły');
        await formFilledIn();
        await type('Tytuł', 'Bieguni (wyd. I)');
        save();
        const body = await answerCreate(dom, {
          ...common,
          credits: [],
          genres: [],
          tags: [],
          itemType: 'book',
          title: 'Bieguni (wyd. I)',
          book: emptyBook,
        });
        expect(body).toMatchObject({
          title: 'Bieguni (wyd. I)',
          fromCandidate: 'bn:b0000004302511',
          credits: [
            {
              candidateCreator: {
                name: 'Olga Tokarczuk',
                sortName: 'Tokarczuk, Olga',
                sourceKey: null,
              },
              role: 'author',
            },
          ],
        });
        await vi.waitFor(() => expect(searchInput()?.value).toBe(''));
        expect(root().querySelector('[role="tablist"]')).not.toBeNull();
      });

      it('saves the edited candidate only once a tag being created is on it', async () => {
        await openSearch(`/add?collection=${dom.id}`);
        searchFor('Bieguni');
        await answerSearch(
          {
            candidates: [bieguni('b0000004302511', 2007, 'summary')],
            sources: [{ source: 'bn', status: 'hit' }],
          },
          bieguni('b0000004302511', 2007, 'full'),
        );
        press('Edytuj szczegóły');
        await formFilledIn();
        const created = await createTag('do-sprzedania');

        save();
        await vi.waitFor(() => expect(canSave()).toBe(false));
        api.expectNone({ method: 'POST', url: `/api/collections/${dom.id}/items` });

        created.flush(forSale);
        await answerTags(domTags);
        const body = await answerCreate(dom, {
          ...common,
          itemType: 'book',
          title: 'Bieguni',
          book: emptyBook,
        });
        expect(body.tagIds).toEqual([forSale.id]);
      });

      describe('duplicates', () => {
        const isbnQuery = 'isbn13=9788308039441';

        /** Searches and shows Bieguni in the preview, in full. */
        async function previewBieguni() {
          await openSearch(`/add?collection=${dom.id}`);
          searchFor('Bieguni');
          await answerSearch(
            {
              candidates: [bieguni('b0000004302511', 2007, 'summary')],
              sources: [{ source: 'bn', status: 'hit' }],
            },
            bieguni('b0000004302511', 2007, 'full'),
          );
        }

        it.each([
          ['owned', 'Masz już tę pozycję w kolekcji Dom Zobacz'],
          ['wanted', 'Ta pozycja jest na liście życzeń w kolekcji Dom Zobacz'],
        ] as const)(
          'says when the book is already %s, and still saves it',
          async (status, says) => {
            duplicates = { [isbnQuery]: [duplicateIn(status)] };
            await previewBieguni();

            expect(duplicateNotice()).toEqual({ text: says, href: `/items/${common.id}` });
            // The summary and the full candidate are one edition: asked once.
            expect(duplicateChecks).toEqual([isbnQuery]);

            press('Zapisz');
            const body = await answerCreate(dom, {
              ...common,
              itemType: 'book',
              title: 'Bieguni',
              book: emptyBook,
            });
            expect(body.title).toBe('Bieguni');
          },
        );

        it('says so in "Edytuj szczegóły" too, by the candidate’s release', async () => {
          duplicates = { 'discogsReleaseId=1563251': [duplicateIn('owned')] };
          await openSearch(`/add?collection=${plyty.id}&itemType=vinyl`);
          searchFor('Komeda Astigmatic');
          await answerSearch(
            { candidates: [astigmatic], sources: [{ source: 'discogs', status: 'hit' }] },
            { ...astigmatic, detail: 'full' },
          );
          press('Edytuj szczegóły');
          await formFilledIn();

          await vi.waitFor(() =>
            expect(duplicateNotice()?.text).toBe('Masz już tę pozycję w kolekcji Dom Zobacz'),
          );
        });

        it('says nothing about a book the person has not got', async () => {
          await previewBieguni();

          expect(duplicateChecks).toEqual([isbnQuery]);
          expect(duplicateNotice()).toBeNull();
        });

        it('checks a record by its release', async () => {
          duplicates = { 'discogsReleaseId=1563251': [duplicateIn('owned')] };
          await openSearch(`/add?collection=${plyty.id}&itemType=vinyl`);
          searchFor('Komeda Astigmatic');
          await answerSearch({
            candidates: [astigmatic],
            sources: [{ source: 'discogs', status: 'hit' }],
          });

          expect(duplicateNotice()?.text).toBe('Masz już tę pozycję w kolekcji Dom Zobacz');
        });
      });

      describe('suggested genres', () => {
        /** Bieguni in full, suggesting two genres of the list and one it no longer has. */
        const suggesting: Candidate = {
          ...bieguni('b0000004302511', 2007, 'full'),
          suggestedGenres: ['fantasy', 'retired-genre', 'crime-thriller'],
        };

        /**
         * Opens Szukaj at `url`, searches Bieguni, answers it in full with `suggesting` and the
         * book genres' list.
         */
        async function findSuggesting(url = `/add?collection=${dom.id}`) {
          await openSearch(url, domShelves);
          searchFor('Bieguni');
          await vi.waitFor(() =>
            api.expectOne({ method: 'POST', url: '/api/lookups/search' }).flush({
              candidates: [bieguni('b0000004302511', 2007, 'summary')],
              sources: [{ source: 'bn', status: 'hit' }],
            }),
          );
          // The app is stable only once both the candidate and the genres' list have answered.
          await vi.waitFor(() => {
            harness.fixture.detectChanges();
            api
              .expectOne(`/api/lookups/candidates/${encodeURIComponent(suggesting.ref)}`)
              .flush(suggesting);
          });
          await vi.waitFor(() => {
            harness.fixture.detectChanges();
            api
              .expectOne(
                ({ url, params }) => url === '/api/genres' && params.get('itemType') === 'book',
              )
              .flush(bookGenres);
          });
          await harness.fixture.whenStable();
        }

        /** The preview's suggested genres' chips, in order. */
        const previewChips = () =>
          [...(preview()?.querySelectorAll('mat-chip') ?? [])].map((chip) =>
            chip.textContent?.replace(/\s+/g, ' ').trim(),
          );

        /** Takes the suggestion `name` off with its ✕. */
        async function dismiss(name: string) {
          preview()
            ?.querySelector<HTMLElement>(`button[aria-label="Usuń gatunek ${name}"]`)
            ?.click();
          await harness.fixture.whenStable();
        }

        /** The shelf the preview's "Półka" shows. */
        const previewShelf = () =>
          preview()?.querySelector('app-shelf-field .mat-mdc-select-value')?.textContent?.trim();

        it('saves the genres the candidate suggests from the preview, in the list order', async () => {
          await findSuggesting();
          expect(previewChips()).toEqual([
            'Kryminał, sensacja, thriller sugerowany',
            'Fantasy sugerowany',
          ]);

          press('Zapisz');
          const body = await answerCreate(dom, {
            ...common,
            itemType: 'book',
            title: 'Bieguni',
            book: emptyBook,
          });
          expect(body).toMatchObject({
            ownershipStatus: 'owned',
            shelfId: null,
            genreIds: [crime.id, fantasy.id],
          });
        });

        it('saves without a suggestion taken off, onto the shelf chosen in the preview', async () => {
          await findSuggesting();
          expect(previewShelf()).toBe('Bez półki');

          await dismiss('Fantasy');
          expect(previewChips()).toEqual(['Kryminał, sensacja, thriller sugerowany']);
          preview()?.querySelector<HTMLElement>('app-shelf-field .mat-mdc-select-trigger')?.click();
          await pick('Sypialnia');
          expect(previewShelf()).toBe('Sypialnia');

          press('Zapisz');
          const body = await answerCreate(dom, {
            ...common,
            itemType: 'book',
            title: 'Bieguni',
            book: emptyBook,
          });
          expect(body).toMatchObject({ shelfId: bedroom.id, genreIds: [crime.id] });
        });

        it('starts from Chcę mieć and the shelf of the wishlist it was opened from', async () => {
          await findSuggesting(
            `/add?collection=${dom.id}&shelf=${salon.id}&ownershipStatus=wanted`,
          );

          expect(await (await toggle('Chcę mieć')).isChecked()).toBe(true);
          await vi.waitFor(() => expect(previewShelf()).toBe('Salon'));
        });

        it('keeps the status chosen but clears the shelf when the collection changes', async () => {
          await findSuggesting(`/add?collection=${dom.id}&shelf=${salon.id}`);
          await vi.waitFor(() => expect(previewShelf()).toBe('Salon'));
          await (await toggle('Chcę mieć')).check();

          root().querySelector<HTMLElement>('header mat-select .mat-mdc-select-trigger')?.click();
          // Not `pick`: the page settles only once Płyty's shelves are answered.
          await vi.waitFor(() =>
            options()
              .find(({ text }) => text === 'Płyty')
              ?.option.click(),
          );
          await answerShelves(plyty);

          await vi.waitFor(() => expect(previewShelf()).toBe('Bez półki'));
          expect(await (await toggle('Chcę mieć')).isChecked()).toBe(true);
        });

        it('preselects the suggestions kept in "Edytuj szczegóły", marked "sugerowany"', async () => {
          await findSuggesting();
          await dismiss('Fantasy');

          press('Edytuj szczegóły');
          await formFilledIn();
          expect(genreChips()).toEqual(['Kryminał, sensacja, thriller sugerowany']);
        });
      });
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

    const openItem = (item: Item) => openItemAt(`/items/${item.id}`, item);
    const progressBar = () => root().querySelector('mat-progress-bar');

    it('shows a loading indicator until the item has loaded', async () => {
      const item: Item = { ...common, itemType: 'book', title: 'Solaris', book: emptyBook };
      await harness.navigateByUrl(`/items/${item.id}`);
      await vi.waitFor(() => expect(progressBar()).not.toBeNull(), lazyPage);
      expect(root().querySelector('h1')).toBeNull();

      api.expectOne(`/api/items/${item.id}`).flush(item);
      await vi.waitFor(
        () => expect(root().querySelector('h1')?.textContent).toBe('Solaris'),
        lazyPage,
      );
      expect(progressBar()).toBeNull();
    });

    it('shows "Nie znaleziono" at its address when the item is missing', async () => {
      const url = `/items/${common.id}`;
      await harness.navigateByUrl(url);
      await vi.waitFor(
        () =>
          api
            .expectOne(`/api/items/${common.id}`)
            .flush(null, { status: 404, statusText: 'Not Found' }),
        lazyPage,
      );

      await vi.waitFor(() => expect(root().querySelector('app-not-found')).not.toBeNull());
      expect(TestBed.inject(Location).path()).toBe(url);
    });

    it('shows "Nie znaleziono" at its address when the item to edit is missing', async () => {
      const url = `/items/${common.id}/edit`;
      await harness.navigateByUrl(url);
      await vi.waitFor(
        () =>
          api
            .expectOne(`/api/items/${common.id}`)
            .flush(null, { status: 404, statusText: 'Not Found' }),
        lazyPage,
      );

      await vi.waitFor(() => expect(root().querySelector('app-not-found')).not.toBeNull());
      expect(TestBed.inject(Location).path()).toBe(url);
    });

    it('stays on the page the person went to when a missing item answers after they left', async () => {
      await harness.navigateByUrl(`/items/${common.id}`);
      await vi.waitFor(() => expect(progressBar()).not.toBeNull(), lazyPage);
      const elsewhere = `/collections/${dom.id}`;
      await harness.navigateByUrl(elsewhere);

      api
        .expectOne(`/api/items/${common.id}`)
        .flush(null, { status: 404, statusText: 'Not Found' });
      await harness.fixture.whenStable();

      expect(root().querySelector('app-not-found')).toBeNull();
      expect(TestBed.inject(Location).path()).toBe(elsewhere);
    });

    it('shows a once-missing item when it is opened again and is there now', async () => {
      const item: Item = { ...common, itemType: 'book', title: 'Solaris', book: emptyBook };
      await harness.navigateByUrl(`/items/${item.id}`);
      await vi.waitFor(
        () =>
          api
            .expectOne(`/api/items/${item.id}`)
            .flush(null, { status: 404, statusText: 'Not Found' }),
        lazyPage,
      );
      await vi.waitFor(() => expect(root().querySelector('app-not-found')).not.toBeNull());
      await harness.navigateByUrl(`/collections/${dom.id}`);

      await harness.navigateByUrl(`/items/${item.id}`);
      await vi.waitFor(() => api.expectOne(`/api/items/${item.id}`).flush(item), lazyPage);

      await vi.waitFor(
        () => expect(root().querySelector('h1')?.textContent).toBe('Solaris'),
        lazyPage,
      );
      expect(root().querySelector('app-not-found')).toBeNull();
      expect(TestBed.inject(Location).path()).toBe(`/items/${item.id}`);
    });

    it('reports any other failure, without a loading indicator left behind', async () => {
      const handleError = vi.spyOn(TestBed.inject(ErrorHandler), 'handleError');
      await harness.navigateByUrl(`/items/${common.id}`);
      await vi.waitFor(
        () =>
          api
            .expectOne(`/api/items/${common.id}`)
            .flush(null, { status: 500, statusText: 'Server Error' }),
        lazyPage,
      );

      await vi.waitFor(() => expect(handleError).toHaveBeenCalledOnce());
      expect(handleError.mock.calls[0][0]).toMatchObject({ status: 500 });
      expect(progressBar()).toBeNull();
      expect(root().querySelector('h1')).toBeNull();
    });

    it('asks for the item again when it is opened again, showing it only once answered', async () => {
      const item: Item = { ...common, itemType: 'book', title: 'Solaris', book: emptyBook };
      await openItem(item);
      await harness.navigateByUrl(`/collections/${dom.id}`);

      await harness.navigateByUrl(`/items/${item.id}`);
      await vi.waitFor(() => expect(progressBar()).not.toBeNull(), lazyPage);
      expect(root().querySelector('h1')).toBeNull();
      api.expectOne(`/api/items/${item.id}`).flush({ ...item, title: 'Solaris (wydanie II)' });

      await vi.waitFor(() =>
        expect(root().querySelector('h1')?.textContent).toBe('Solaris (wydanie II)'),
      );
    });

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

    const solaris: Item = { ...common, itemType: 'book', title: 'Solaris', book: emptyBook };

    it('lists the creators as "Name · rola" in the printed order', async () => {
      await openItem({
        ...solaris,
        title: 'Bieguni',
        credits: [
          { creator: tokarczuk, role: 'author', position: 0 },
          {
            creator: {
              id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e81',
              name: 'Jennifer Croft',
              sortName: null,
            },
            role: 'translator',
            position: 1,
          },
        ],
      });

      const credits = [...(section('Twórcy')?.querySelectorAll('li') ?? [])].map((li) =>
        li.textContent?.trim(),
      );
      expect(credits).toEqual(['Olga Tokarczuk · autor', 'Jennifer Croft · tłumacz']);
    });

    it('shows the genres as chips under "Organizacja i klasyfikacja"', async () => {
      await openItemAt(`/items/${common.id}`, {
        ...common,
        itemType: 'book',
        title: 'Solaris',
        book: emptyBook,
        genres: [scienceFiction, fantasy],
      });

      const organisation = section('Organizacja i klasyfikacja');
      expect(
        [...(organisation?.querySelectorAll('.genres li') ?? [])].map((chip) =>
          chip.textContent?.trim(),
        ),
      ).toEqual(['Science fiction', 'Fantasy']);
      expect(organisation?.textContent).toContain('Gatunki');
    });

    it('shows the shelf and the tags as chips under "Organizacja i klasyfikacja"', async () => {
      await openItemAt(`/items/${common.id}`, {
        ...common,
        itemType: 'book',
        title: 'Solaris',
        book: emptyBook,
        shelf: salon,
        tags: [gift, favourite],
      });

      const organisation = section('Organizacja i klasyfikacja');
      expect(organisation?.textContent).toMatch(/Półka\s*Salon/);
      expect(
        [...(organisation?.querySelectorAll('.tags li') ?? [])].map((chip) =>
          chip.textContent?.trim(),
        ),
      ).toEqual(['prezent', 'ulubione']);
      expect(organisation?.textContent).toContain('Tagi');
    });

    it('shows the cover, then the photo, large, and the placeholder when there is neither', async () => {
      const pictures = () =>
        [...root().querySelectorAll('aside app-item-picture')].map(
          (picture) => picture.querySelector('img')?.getAttribute('src') ?? null,
        );
      await openItem({ ...solaris, id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4ea1', cover, photo });
      expect(pictures()).toEqual([cover.largeUrl, photo.largeUrl]);
      expect(root().querySelector('aside img[alt="Zdjęcie: Solaris"]')).not.toBeNull();

      await openItem(solaris);
      expect(pictures()).toEqual([null]);
    });

    it('shows neither Półka nor Tagi for an item without them', async () => {
      await openItem(solaris);

      const organisation = section('Organizacja i klasyfikacja');
      expect(organisation?.textContent).not.toContain('Półka');
      expect(organisation?.textContent).not.toContain('Tagi');
    });

    it('shows no Twórcy for an item without credits, nor "Źródła" for one entered by hand', async () => {
      await openItem(solaris);

      expect(section('Twórcy')).toBeUndefined();
      expect(root().querySelector('.sources')).toBeNull();
    });

    it('links the sources an item came from under "Źródła"', async () => {
      await openItem({
        ...solaris,
        externalIds: {
          bn: { recordId: 'b0000006108474' },
          discogs: { releaseId: null, masterId: 34567 },
        },
      });
      const sources = root().querySelector('.sources');
      expect(sources?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
        'Źródła: Biblioteka Narodowa · Dane z Discogs',
      );
      expect([...(sources?.querySelectorAll('a') ?? [])].map((link) => link.href)).toEqual([
        expect.stringContaining('b0000006108474'),
        'https://www.discogs.com/master/34567',
      ]);
    });

    it('offers Edytuj, which opens "Edytuj pozycję"', async () => {
      await openItem(solaris);

      const edit = [...root().querySelectorAll('.actions a')].find(
        (link) => link.textContent?.trim() === 'Edytuj',
      );
      expect(edit?.getAttribute('href')).toBe(`/items/${solaris.id}/edit`);
    });

    it('deletes the item only once confirmed, then shows its collection', async () => {
      await openItem(solaris);

      press('Usuń');
      const asked = await dialog();
      expect(await asked.getTitleText()).toBe('Usunąć „Solaris”?');
      expect(await asked.getContentText()).toBe('Tej operacji nie można cofnąć.');
      press('Anuluj');
      await vi.waitFor(async () =>
        expect(await overlay.getAllHarnesses(MatDialogHarness)).toEqual([]),
      );
      api.expectNone({ method: 'DELETE' });

      press('Usuń');
      await dialog();
      [...document.querySelectorAll<HTMLElement>('mat-dialog-actions button')]
        .find((button) => button.textContent?.trim() === 'Usuń')
        ?.click();
      await vi.waitFor(() =>
        api.expectOne({ method: 'DELETE', url: `/api/items/${solaris.id}` }).flush(null),
      );
      await landsOn(`/collections/${dom.id}`);
    });

    describe('"Mam to"', () => {
      const wanted: Item = {
        ...solaris,
        id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e7f',
        ownershipStatus: 'wanted',
        priority: 'high',
      };

      /** The dialog's input under the label `text`. */
      const dialogField = (text: string) => {
        const formField = [
          ...document.querySelectorAll('mat-dialog-container mat-form-field'),
        ].find((candidate) => candidate.querySelector('mat-label')?.textContent?.trim() === text);
        const input = formField?.querySelector('input');
        if (!input) throw new Error(`No dialog field labelled "${text}"`);
        return input;
      };

      /** Types `value` into the dialog's field under `text`, as a person would. */
      async function typeInDialog(text: string, value: string) {
        const input = dialogField(text);
        input.value = value;
        input.dispatchEvent(new Event('input'));
        input.dispatchEvent(new Event('blur'));
        await harness.fixture.whenStable();
      }

      /** The snackbar, once the dialog has closed and the page has said so. */
      const snackBar = () => vi.waitFor(() => overlay.getHarness(MatSnackBarHarness));

      const opensDialog = () => vi.waitFor(() => expect(dialogTitle()).toBe('Mam to!'));
      const markOwnedUrl = `/api/items/${wanted.id}/mark-owned`;

      it('is offered only on a wanted item', async () => {
        await openItem(solaris);
        expect(text()).not.toContain('Mam to');

        await openItem(wanted);
        expect(text()).toContain('Mam to');
      });

      it('records the purchase, then shows Mam with the purchase card and says so', async () => {
        await openItem({ ...wanted, photo });

        press('Mam to');
        await opensDialog();
        const content = document.querySelector('mat-dialog-content')?.textContent ?? '';
        expect(
          document.querySelector('mat-dialog-content app-item-picture img')?.getAttribute('src'),
        ).toBe(photo.thumbUrl);
        expect(content).toContain('Solaris');
        expect(content).toContain('Dom');
        await typeInDialog('Cena zakupu', '45,9');
        press('Zapisz');

        const request = await vi.waitFor(() =>
          api.expectOne({ method: 'POST', url: markOwnedUrl }),
        );
        const today = toIsoDate(new Date());
        expect(request.request.body).toEqual({
          purchasePrice: { amountMinor: 4590, currency: 'PLN' },
          purchaseDate: today,
        });
        request.flush({
          ...wanted,
          ownershipStatus: 'owned',
          purchase: { price: { amountMinor: 4590, currency: 'PLN' }, date: today },
        } satisfies Item);

        expect(await (await snackBar()).getMessage()).toBe('Przeniesiono do posiadanych');
        expect(await overlay.getAllHarnesses(MatDialogHarness)).toEqual([]);
        expect(text()).toContain('Mam');
        expect(text()).not.toContain('Chcę mieć');
        expect(text()).not.toContain('Mam to');
        expect(section('Szczegóły zakupu')?.textContent).toContain('45,90');
        api.expectNone({ method: 'GET' });
      });

      it('starts from the price and date the item kept, and an empty price sends none', async () => {
        await openItem({
          ...wanted,
          purchase: { price: { amountMinor: 1200, currency: 'PLN' }, date: '2025-03-01' },
        });

        press('Mam to');
        await opensDialog();
        expect(dialogField('Cena zakupu').value).toBe('12,00');
        expect(dialogField('Data zakupu').value).toBe('01.03.2025');
        await typeInDialog('Cena zakupu', '');
        press('Zapisz');

        const request = await vi.waitFor(() =>
          api.expectOne({ method: 'POST', url: markOwnedUrl }),
        );
        expect(request.request.body).toEqual({ purchasePrice: null, purchaseDate: '2025-03-01' });
        request.flush({ ...wanted, ownershipStatus: 'owned' } satisfies Item);
        await snackBar();
      });

      it('sends nothing for a price that is not an amount, nor on Anuluj', async () => {
        await openItem(wanted);

        press('Mam to');
        await opensDialog();
        await typeInDialog('Cena zakupu', 'dużo');
        press('Zapisz');
        await vi.waitFor(() =>
          expect(document.querySelector('mat-dialog-container mat-error')?.textContent).toContain(
            'Podaj kwotę',
          ),
        );
        press('Anuluj');
        await vi.waitFor(async () =>
          expect(await overlay.getAllHarnesses(MatDialogHarness)).toEqual([]),
        );
        api.expectNone({ method: 'POST' });
        expect(text()).toContain('Chcę mieć · wysoki');
      });
    });
    describe('"Przenieś"', () => {
      const shelved: Item = { ...solaris, shelf: salon, tags: [gift] };
      const moveUrl = `/api/items/${solaris.id}/move`;

      const opensDialog = () => vi.waitFor(() => expect(dialogTitle()).toBe('Przenieś „Solaris”'));
      const dialogText = () =>
        document.querySelector('mat-dialog-content')?.textContent?.replace(/\s+/g, ' ') ?? '';
      /** The dialog's own "Przenieś": the page has a button of that name too. */
      const confirmMove = () =>
        document.querySelector<HTMLElement>('mat-dialog-container button[type=submit]')?.click();
      const noDialog = () =>
        vi.waitFor(async () => expect(await overlay.getAllHarnesses(MatDialogHarness)).toEqual([]));

      it('offers the other collections, with the note', async () => {
        await openItem(shelved);

        press('Przenieś');
        await opensDialog();
        expect(dialogText()).toContain(
          'Półka zostanie wyczyszczona, tagi zostaną dopasowane po nazwie.',
        );
        document
          .querySelector<HTMLElement>('mat-dialog-container .mat-mdc-select-trigger')
          ?.click();
        await vi.waitFor(() => expect(options().map(({ text }) => text)).toEqual(['Płyty']));
        press('Anuluj');
        await noDialog();
        api.expectNone({ method: 'POST' });
      });

      it('moves the item, then shows it in the new collection and says so', async () => {
        await openItem(shelved);

        press('Przenieś');
        await opensDialog();
        document
          .querySelector<HTMLElement>('mat-dialog-container .mat-mdc-select-trigger')
          ?.click();
        await pick('Płyty');
        confirmMove();

        const request = await vi.waitFor(() => api.expectOne({ method: 'POST', url: moveUrl }));
        expect(request.request.body).toEqual({ collectionId: plyty.id });
        request.flush({ ...shelved, collection: plyty, shelf: null } satisfies Item);

        const snackBar = await vi.waitFor(() => overlay.getHarness(MatSnackBarHarness));
        expect(await snackBar.getMessage()).toBe('Przeniesiono do kolekcji „Płyty”');
        await noDialog();
        expect(root().querySelector('.breadcrumb')?.textContent).toContain('Płyty');
        expect(section('Organizacja i klasyfikacja')?.textContent).not.toContain('Salon');
        api.expectNone({ method: 'GET' });
      });

      it('asks for a collection before sending anything', async () => {
        await openItem(shelved);

        press('Przenieś');
        await opensDialog();
        confirmMove();

        await vi.waitFor(() =>
          expect(document.querySelector('mat-dialog-container mat-error')?.textContent).toContain(
            'Wybierz kolekcję',
          ),
        );
        api.expectNone({ method: 'POST' });
        press('Anuluj');
        await noDialog();
      });

      it('is not offered when there is no other collection to move to', async () => {
        await openItemAt(`/items/${shelved.id}`, shelved, undefined, [dom]);

        expect(text()).not.toContain('Przenieś');
      });
    });
  });

  describe('"Edytuj pozycję"', () => {
    const saved: Item = {
      ...common,
      itemType: 'book',
      title: 'Solaris',
      rating: 4,
      purchase: { price: { amountMinor: 3990, currency: 'PLN' }, date: '2022-05-14' },
      notes: 'Prezent',
      credits: [{ creator: tokarczuk, role: 'author', position: 0 }],
      genres: [fantasy],
      shelf: salon,
      tags: [gift],
      book: { ...emptyBook, publisher: 'Iskry', year: 1961, isbn13: '9788370541538' },
    };
    const editUrl = `/items/${saved.id}/edit`;

    it('holds the saved item without Typ, and saves every field', async () => {
      await openItemAt(editUrl, saved, domShelves);

      expect(root().querySelector('h1')?.textContent).toBe('Edytuj pozycję');
      expect(field('Tytuł')?.value).toBe('Solaris');
      expect(field('Wydawca')?.value).toBe('Iskry');
      expect(field('ISBN')?.value).toBe('9788370541538');
      expect(field('Cena')?.value).toBe('39,90');
      expect(field('Data zakupu')?.value).toBe('14.05.2022');
      expect(creditRows()).toHaveLength(1);
      expect(creditRows()[0].textContent).toContain('Olga Tokarczuk');
      // An existing creator is never edited here: no name or sort name field.
      expect(creditRows()[0].querySelector('input')).toBeNull();
      expect(roleOf(0)).toBe('autor');
      expect(genreChips()).toEqual(['Fantasy']);
      await vi.waitFor(() =>
        expect(
          root().querySelector('app-shelf-field .mat-mdc-select-value')?.textContent?.trim(),
        ).toBe('Salon'),
      );
      expect(root().querySelector('app-tags-field mat-chip-row')?.textContent).toContain('prezent');
      expect(await page.getAllHarnesses(MatButtonToggleHarness.with({ text: 'Winyl' }))).toEqual(
        [],
      );
      expect(text()).not.toContain('Typ');
      expect(text()).not.toContain('Niezapisane zmiany');

      await type('Tytuł', 'Solaris (wydanie II)');
      expect(text()).toContain('Niezapisane zmiany');
      save();
      let body: UpdateItemRequest | undefined;
      await vi.waitFor(() => {
        const request = api.expectOne({ method: 'PUT', url: `/api/items/${saved.id}` });
        body = request.request.body as UpdateItemRequest;
        request.flush({ ...saved, title: 'Solaris (wydanie II)' });
      });

      expect(body).toEqual({
        itemType: 'book',
        title: 'Solaris (wydanie II)',
        ownershipStatus: 'owned',
        priority: null,
        rating: 4,
        consumed: false,
        purchasePrice: { amountMinor: 3990, currency: 'PLN' },
        purchaseDate: '2022-05-14',
        notes: 'Prezent',
        credits: [{ creatorId: tokarczuk.id, role: 'author' }],
        genreIds: [fantasy.id],
        shelfId: salon.id,
        tagIds: [gift.id],
        book: {
          subtitle: null,
          publisher: 'Iskry',
          year: 1961,
          language: null,
          pageCount: null,
          series: null,
          volumeNumber: null,
          binding: null,
          isbn: '9788370541538',
        },
      });
      // Saved, so leaving asks nothing; the item's page shows the saved item without asking again.
      await landsOn(`/items/${saved.id}`);
      await vi.waitFor(() => expect(root().querySelector('h1')?.textContent).toBe(body?.title));
      await answerCollections([dom, plyty]);
      expect(await overlay.getAllHarnesses(MatDialogHarness)).toEqual([]);
      api.expectNone({ method: 'GET', url: `/api/items/${saved.id}` });
    });

    it('checks for other copies of the edition, leaving out the item itself', async () => {
      const query = `isbn13=9788370541538&excludeItemId=${saved.id}`;
      duplicates = { [query]: [{ ...duplicateIn('wanted'), itemId: gift.id }] };
      await openItemAt(editUrl, saved);

      expect(duplicateChecks).toEqual([query]);
      expect(duplicateNotice()).toEqual({
        text: 'Ta pozycja jest na liście życzeń w kolekcji Dom Zobacz',
        href: `/items/${gift.id}`,
      });
    });

    it('checks a saved record by its release, leaving out the item itself', async () => {
      await openItemAt(editUrl, {
        ...common,
        itemType: 'vinyl',
        title: 'Astigmatic',
        externalIds: { discogs: { releaseId: 1563251, masterId: null } },
        vinyl: emptyVinyl,
      });

      expect(duplicateChecks).toEqual([`discogsReleaseId=1563251&excludeItemId=${saved.id}`]);
      expect(duplicateNotice()).toBeNull();
    });

    it('brings back a wanted item’s kept price and date when it is switched to Mam', async () => {
      await openItemAt(editUrl, {
        ...saved,
        ownershipStatus: 'wanted',
        priority: 'high',
        purchase: { price: { amountMinor: 9900, currency: 'PLN' }, date: '2023-01-02' },
      });
      expect(field('Cena')).toBeNull();
      expect(text()).toContain('Cena i data zakupu zostaną zachowane');

      await (await toggle('Mam')).check();

      expect(field('Cena')?.value).toBe('99,00');
      expect(field('Data zakupu')?.value).toBe('02.01.2023');
    });

    it('removes a credit, which counts as an unsaved change', async () => {
      await openItemAt(editUrl, saved);

      creditRows()[0]
        .querySelector<HTMLButtonElement>('button[aria-label="Usuń twórcę Olga Tokarczuk"]')
        ?.click();
      await harness.fixture.whenStable();

      expect(creditRows()).toEqual([]);
      expect(text()).toContain('Niezapisane zmiany');
      save();
      await vi.waitFor(() => {
        const request = api.expectOne({ method: 'PUT', url: `/api/items/${saved.id}` });
        expect((request.request.body as UpdateItemRequest).credits).toEqual([]);
        request.flush({ ...saved, credits: [] });
      });
      await landsOn(`/items/${saved.id}`);
    });

    it('keeps a retired genre the list no longer offers, and removing one is a change', async () => {
      const retired: Genre = {
        id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e94',
        slug: 'retired',
        name: 'Wycofany',
      };
      await openItemAt(editUrl, { ...saved, genres: [retired, fantasy] });
      expect(genreChips()).toEqual(['Wycofany', 'Fantasy']);
      await openGenres('book', bookGenres);
      expect(options().map(({ text }) => text)).toEqual([
        'Kryminał, sensacja, thriller',
        'Science fiction',
      ]);

      root().querySelector<HTMLButtonElement>('button[aria-label="Usuń gatunek Fantasy"]')?.click();
      await harness.fixture.whenStable();

      expect(text()).toContain('Niezapisane zmiany');
      save();
      await vi.waitFor(() => {
        const request = api.expectOne({ method: 'PUT', url: `/api/items/${saved.id}` });
        expect((request.request.body as UpdateItemRequest).genreIds).toEqual([retired.id]);
        request.flush({ ...saved, genres: [retired] });
      });
      await landsOn(`/items/${saved.id}`);
    });

    it('saves only once a tag being created is on the item', async () => {
      await openItemAt(editUrl, saved, domShelves);
      const created = await createTag('do-sprzedania');

      save();
      await vi.waitFor(() => expect(canSave()).toBe(false));
      api.expectNone({ method: 'PUT', url: `/api/items/${saved.id}` });

      created.flush(forSale);
      await answerTags(domTags);
      await vi.waitFor(() => {
        const request = api.expectOne({ method: 'PUT', url: `/api/items/${saved.id}` });
        expect(request.request.body).toMatchObject({ tagIds: [gift.id, forSale.id] });
        request.flush({ ...saved, tags: [gift, forSale] });
      });
      await landsOn(`/items/${saved.id}`);
      await answerCollections([dom, plyty]);
    });

    it('shows the cover beside the photo, and links a new photo after saving the fields', async () => {
      await openItemAt(editUrl, { ...saved, cover, photo });
      expect(photoField()?.querySelector('img[alt="Okładka: Solaris"]')?.getAttribute('src')).toBe(
        cover.thumbUrl,
      );
      expect(photoShown()).toBe(photo.thumbUrl);

      choosePhoto();
      await answerUpload(newPhoto);
      await vi.waitFor(() => expect(photoShown()).toBe(newPhoto.thumbUrl));
      expect(text()).toContain('Niezapisane zmiany');
      save();
      await vi.waitFor(() =>
        api
          .expectOne({ method: 'PUT', url: `/api/items/${saved.id}` })
          .flush({ ...saved, cover, photo }),
      );
      await vi.waitFor(() => {
        const request = api.expectOne({ method: 'PUT', url: `/api/items/${saved.id}/photo` });
        expect(request.request.body).toEqual({ imageId: newPhoto.imageId });
        request.flush({ ...saved, cover, photo: Picture.parse(newPhoto) });
      });
      await landsOn(`/items/${saved.id}`);
    });

    it('unlinks a removed photo after saving the fields', async () => {
      await openItemAt(editUrl, { ...saved, photo });

      press('Usuń');
      await harness.fixture.whenStable();
      expect(photoShown()).toBeUndefined();
      expect(text()).toContain('Niezapisane zmiany');
      save();
      await vi.waitFor(() =>
        api.expectOne({ method: 'PUT', url: `/api/items/${saved.id}` }).flush({ ...saved, photo }),
      );
      await vi.waitFor(() =>
        api.expectOne({ method: 'DELETE', url: `/api/items/${saved.id}/photo` }).flush(saved),
      );
      await landsOn(`/items/${saved.id}`);
    });

    it('goes back with Anuluj, asking first when something changed', async () => {
      await openItemAt(editUrl, saved);
      await type('Notatki', 'Do oddania');

      press('Anuluj');
      await asksToDiscard();
      press('Zostań');
      await vi.waitFor(() => expect(dialogTitle()).toBeNull());
      expect(TestBed.inject(Router).url).toBe(editUrl);

      press('Anuluj');
      await asksToDiscard();
      press('Odrzuć');
      await landsOn(`/items/${saved.id}`);
      api.expectNone({ method: 'PUT' });
    });
  });
});
