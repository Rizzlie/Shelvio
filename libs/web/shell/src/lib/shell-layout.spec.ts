import { BreakpointObserver } from '@angular/cdk/layout';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatSidenavHarness } from '@angular/material/sidenav/testing';
import { provideRouter, Router } from '@angular/router';
import { provideI18n } from '@shelvio/web/shared/i18n';
import { of } from 'rxjs';
import { ShellLayout } from './shell-layout';

@Component({
  imports: [ShellLayout],
  template: `
    <app-shell-layout>
      <i shellNav id="nav"></i>
      <i shellAccount id="account"></i>
      <i shellSearch id="search"></i>
      <i shellAdd id="add"></i>
      <i shellFab id="fab"></i>
      <i id="page"></i>
    </app-shell-layout>
  `,
})
class LayoutHost {}

@Component({ template: '' })
class Blank {}

const menuButton = MatButtonHarness.with({ selector: '[aria-label="Otwórz menu"]' });

/** Renders the layout as on a phone (`handset`) or a desktop, once its text has loaded. */
async function renderLayout({ handset }: { handset: boolean }) {
  TestBed.configureTestingModule({
    providers: [
      provideI18n(),
      provideRouter([{ path: '**', component: Blank }]),
      {
        provide: BreakpointObserver,
        useValue: { observe: () => of({ matches: handset, breakpoints: {} }) },
      },
    ],
  });
  const fixture = TestBed.createComponent(LayoutHost);
  const element: HTMLElement = fixture.nativeElement;
  const loader = TestbedHarnessEnvironment.loader(fixture);
  const sidenav = await loader.getHarness(MatSidenavHarness);
  // The shared scope loads asynchronously; the wordmark shows once it has.
  await vi.waitFor(async () => {
    await fixture.whenStable();
    expect(element.querySelector('.wordmark')?.textContent?.trim()).toBe('Shelvio');
  });
  return { element, loader, sidenav };
}

/** The ids of the projected elements inside `region`, in order. */
const slotsIn = (element: HTMLElement, region: string) =>
  [...element.querySelectorAll(`${region} i`)].map((slot) => slot.id);

describe('ShellLayout', () => {
  it('keeps the sidebar open beside the content on a desktop, with no menu button', async () => {
    const { loader, sidenav } = await renderLayout({ handset: false });

    expect(await sidenav.getMode()).toBe('side');
    expect(await sidenav.isOpen()).toBe(true);
    expect(await loader.hasHarness(menuButton)).toBe(false);
  });

  it('puts navigation and the account in the sidebar, search and Dodaj in the top bar', async () => {
    const { element } = await renderLayout({ handset: false });

    expect(slotsIn(element, 'mat-sidenav')).toEqual(['nav', 'account']);
    expect(slotsIn(element, 'header')).toEqual(['search', 'add']);
    expect(slotsIn(element, 'main')).toEqual(['page']);
  });

  it('hides the sidebar behind a menu button on a phone', async () => {
    const { loader, sidenav } = await renderLayout({ handset: true });

    expect(await sidenav.getMode()).toBe('over');
    expect(await sidenav.isOpen()).toBe(false);

    await (await loader.getHarness(menuButton)).click();

    expect(await sidenav.isOpen()).toBe(true);
  });

  it('closes the drawer once the person goes somewhere', async () => {
    const { loader, sidenav } = await renderLayout({ handset: true });
    await (await loader.getHarness(menuButton)).click();

    await TestBed.inject(Router).navigateByUrl('/gdzie-indziej');

    expect(await sidenav.isOpen()).toBe(false);
  });

  it('shows the floating Dodaj button only on a phone', async () => {
    const desktop = await renderLayout({ handset: false });
    expect(desktop.element.querySelector<HTMLElement>('.fab')?.hidden).toBe(true);
    TestBed.resetTestingModule();

    const phone = await renderLayout({ handset: true });
    expect(phone.element.querySelector<HTMLElement>('.fab')?.hidden).toBe(false);
    expect(slotsIn(phone.element, '.fab')).toEqual(['fab']);
  });
});
