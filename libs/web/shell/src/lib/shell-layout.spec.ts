import { BreakpointObserver } from '@angular/cdk/layout';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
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
class Host {}

@Component({ template: '' })
class Blank {}

/** Renders the layout as on a phone (`handset`) or a desktop. */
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
  const fixture = TestBed.createComponent(Host);
  const element: HTMLElement = fixture.nativeElement;
  const loader = TestbedHarnessEnvironment.loader(fixture);
  const sidenav = await loader.getHarness(MatSidenavHarness);
  const menuButton = () =>
    element.querySelector<HTMLButtonElement>('button[aria-label="Otwórz menu"]');
  await vi.waitFor(() => {
    fixture.detectChanges();
    expect(element.querySelector('.wordmark')?.textContent?.trim()).toBe('Shelvio');
  });
  return { fixture, element, sidenav, menuButton };
}

/** The ids of the projected elements inside `region`, in order. */
const slotsIn = (element: HTMLElement, region: string) =>
  [...element.querySelectorAll(`${region} i`)].map((slot) => slot.id);

describe('ShellLayout', () => {
  it('keeps the sidebar open beside the content on a desktop, with no menu button', async () => {
    const { sidenav, menuButton } = await renderLayout({ handset: false });

    expect(await sidenav.getMode()).toBe('side');
    expect(await sidenav.isOpen()).toBe(true);
    expect(menuButton()).toBeNull();
  });

  it('puts navigation and the account in the sidebar, search and Dodaj in the top bar', async () => {
    const { element } = await renderLayout({ handset: false });

    expect(slotsIn(element, 'mat-sidenav')).toEqual(['nav', 'account']);
    expect(slotsIn(element, 'header')).toEqual(['search', 'add']);
    expect(slotsIn(element, 'main')).toEqual(['page']);
  });

  it('hides the sidebar behind a menu button on a phone', async () => {
    const { fixture, sidenav, menuButton } = await renderLayout({ handset: true });

    expect(await sidenav.getMode()).toBe('over');
    expect(await sidenav.isOpen()).toBe(false);

    menuButton()?.click();
    fixture.detectChanges();

    expect(await sidenav.isOpen()).toBe(true);
  });

  it('closes the drawer once the person goes somewhere', async () => {
    const { fixture, sidenav, menuButton } = await renderLayout({ handset: true });
    menuButton()?.click();
    fixture.detectChanges();

    await TestBed.inject(Router).navigateByUrl('/gdzie-indziej');
    fixture.detectChanges();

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
