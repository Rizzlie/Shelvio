import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component, DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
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

  const harness = await RouterTestingHarness.create('/');
  const element: HTMLElement = harness.fixture.nativeElement;
  const signOutButton = () =>
    element.querySelector<HTMLButtonElement>('button[aria-label="Wyloguj"]');
  await vi.waitFor(() => {
    harness.detectChanges();
    expect(signOutButton()).not.toBeNull();
  });
  return {
    harness,
    element,
    api,
    signOutButton,
    loader: TestbedHarnessEnvironment.loader(harness.fixture),
  };
}

describe('SignedInShell', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it("shows the signed-in person's name and email in the sidebar, and the page beside it", async () => {
    const { element } = await renderShell();

    const sidebar = element.querySelector('mat-sidenav')?.textContent ?? '';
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
    const { harness, api, signOutButton } = await renderShell();

    signOutButton()?.click();
    api.expectOne({ method: 'POST', url: '/api/auth/sign-out' }).flush(null);

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/login'));
    harness.detectChanges();
  });
});
