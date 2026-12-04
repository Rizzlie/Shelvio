import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component, DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatButtonToggleHarness } from '@angular/material/button-toggle/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Me } from '@shelvio/shared/contracts';
import { CurrentUserStore } from '@shelvio/web/identity/data-access';
import { provideI18n } from '@shelvio/web/shared/i18n';
import { SignedInShell } from './signed-in-shell';

const anna: Me = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e5f',
  email: 'anna.kowalska@example.com',
  name: 'Anna Kowalska',
  avatarUrl: null,
};

const dom = '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e60';

@Component({ template: '<i id="page"></i>' })
class Page {}

/** Opens a page inside the shell with Anna signed in. */
async function renderShell() {
  TestBed.configureTestingModule({
    providers: [
      provideI18n(),
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([
        { path: '', component: SignedInShell, children: [{ path: '', component: Page }] },
        { path: 'login', component: Page },
      ]),
    ],
  });
  const api = TestBed.inject(HttpTestingController);
  const signingIn = TestBed.inject(CurrentUserStore).load();
  api.expectOne('/api/me').flush(anna);
  await signingIn;

  const { fixture } = await RouterTestingHarness.create('/');
  // "Moje kolekcje" asks for the person's collections.
  await vi.waitFor(() =>
    api.expectOne('/api/collections').flush([{ id: dom, name: 'Dom', role: 'owner' }]),
  );
  const loader = TestbedHarnessEnvironment.loader(fixture);
  // The shared scope loads asynchronously; the button is labelled once it has.
  const signOutButton = await vi.waitFor(() =>
    loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Wyloguj"]' })),
  );
  return { element: fixture.nativeElement as HTMLElement, api, loader, signOutButton };
}

describe('SignedInShell', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it("shows the signed-in person's name and email in the sidebar, and the page beside it", async () => {
    const { element } = await renderShell();

    const sidebar = element.querySelector('mat-sidenav')?.textContent ?? '';
    expect(sidebar).toContain('Moje kolekcje');
    expect(sidebar).toContain('Dom');
    expect(sidebar).toContain('Anna Kowalska');
    expect(sidebar).toContain('anna.kowalska@example.com');
    expect(element.querySelector('main #page')).not.toBeNull();
  });

  it('switches the theme mode from the sidebar', async () => {
    const { loader } = await renderShell();

    const dark = await loader.getHarness(MatButtonToggleHarness.with({ text: 'Ciemny' }));
    await dark.check();

    expect(TestBed.inject(DOCUMENT).documentElement.getAttribute('data-theme-mode')).toBe('dark');
  });

  it('signs out of this device from the sidebar and goes to the sign-in screen', async () => {
    const { api, signOutButton } = await renderShell();

    await signOutButton.click();
    api.expectOne({ method: 'POST', url: '/api/auth/sign-out' }).flush(null);

    // The store navigates once the API has answered.
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/login'));
  });
});
