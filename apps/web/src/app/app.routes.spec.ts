import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Collection, Me } from '@shelvio/shared/contracts';
import { provideI18n } from '@shelvio/web/shared/i18n';
import { provideAppRouter } from './app-router';

const notFound =
  'Nie znaleziono — ta kolekcja lub pozycja nie istnieje albo nie masz do niej dostępu.';

const ada: Me = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e5f',
  email: 'ada@example.com',
  name: 'Ada Lovelace',
  avatarUrl: null,
};

const dom: Collection = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e60', name: 'Dom', role: 'owner' };

describe('app routes', () => {
  let harness: RouterTestingHarness;
  let api: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideAppRouter(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18n(),
      ],
    });
    harness = await RouterTestingHarness.create();
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  /** Opens `url`, answering the sign-in check with `me` (`null`: signed out). */
  async function open(url: string, me: Me | null) {
    const navigation = harness.navigateByUrl(url);
    await vi.waitFor(() =>
      me
        ? api.expectOne('/api/me').flush(me)
        : api.expectOne('/api/me').flush(null, { status: 401, statusText: 'Unauthorized' }),
    );
    await navigation;
  }

  const shownText = () => harness.routeNativeElement?.textContent?.trim();

  it('shows the 404 screen for an unknown route and keeps its URL, without asking who is signed in', async () => {
    await harness.navigateByUrl('/kolekcje/nie-ma-takiej');

    // The scope's translations load after the route renders; the pipe then updates the screen.
    await vi.waitFor(() => expect(shownText()).toBe(notFound));
    expect(TestBed.inject(Router).url).toBe('/kolekcje/nie-ma-takiej');
  });

  it('shows a signed-out person the sign-in screen', async () => {
    await open('/', null);

    expect(TestBed.inject(Router).url).toBe('/login');
    await vi.waitFor(() => expect(shownText()).toContain('Zaloguj przez Google'));
  });

  /** Answers the sidebar's "Moje kolekcje" with `collections`. */
  const answerSidebar = (collections: Collection[]) =>
    vi.waitFor(() => api.expectOne('/api/collections').flush(collections));

  const sidebarText = () =>
    harness.routeNativeElement?.querySelector('mat-sidenav')?.textContent ?? '';

  it('shows a signed-in person the shell, with their collections, name and email in the sidebar', async () => {
    await open('/', ada);
    await answerSidebar([dom]);

    expect(TestBed.inject(Router).url).toBe('/');
    await vi.waitFor(() => {
      expect(sidebarText()).toContain('Moje kolekcje');
      expect(sidebarText()).toContain('Dom');
      expect(sidebarText()).toContain('Ada Lovelace');
      expect(sidebarText()).toContain('ada@example.com');
    });
    expect(harness.routeNativeElement?.querySelector('main')?.textContent?.trim()).toBe('');
  });

  it('opens a collection at its route, empty until items exist', async () => {
    const opening = open(`/collections/${dom.id}`, ada);
    await vi.waitFor(() => api.expectOne(`/api/collections/${dom.id}`).flush(dom));
    await opening;
    await answerSidebar([dom]);
    await vi.waitFor(() =>
      api.expectOne(`/api/collections/${dom.id}/items`).flush({ items: [], nextCursor: null }),
    );

    await vi.waitFor(() => {
      const page = harness.routeNativeElement?.querySelector('main')?.textContent ?? '';
      expect(page).toContain('Dom');
      expect(page).toContain('Właściciel');
      expect(page).toContain('Ta kolekcja jest pusta');
    });
  });

  it('shows "Nie znaleziono" at the address of a collection the API does not show', async () => {
    const url = `/collections/${dom.id}`;
    const opening = open(url, ada);
    await vi.waitFor(() =>
      api.expectOne(`/api/collections/${dom.id}`).flush(
        {
          type: 'about:blank',
          title: 'Not Found',
          status: 404,
          code: 'common.notFound',
          params: {},
        },
        { status: 404, statusText: 'Not Found' },
      ),
    );
    await opening;

    await vi.waitFor(() => expect(shownText()).toBe(notFound));
    expect(TestBed.inject(Location).path()).toBe(url);
  });

  it('shows the no-access screen without asking who is signed in', async () => {
    await harness.navigateByUrl('/no-access?code=auth.inviteOnly');

    await vi.waitFor(() => expect(shownText()).toContain('Shelvio działa na zaproszenia.'));
  });

  it('shows anyone the "O aplikacji" page, with the credits and the rights contact, without asking who is signed in', async () => {
    await harness.navigateByUrl('/about');

    await vi.waitFor(() => expect(shownText()).toContain('is a trademark of Zink Media, LLC.'));
    const page = harness.routeNativeElement;
    for (const source of [
      'Biblioteka Narodowa',
      'e-ISBN',
      'Open Library',
      'MusicBrainz',
      'Cover Art Archive',
    ]) {
      expect(page?.textContent).toContain(source);
    }
    expect(page?.querySelector('a[href="mailto:contact@example.com"]')?.textContent).toBe(
      'contact@example.com',
    );
  });
});
