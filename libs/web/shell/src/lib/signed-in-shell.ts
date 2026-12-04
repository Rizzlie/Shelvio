import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AddItemButton, CollectionsNav } from '@shelvio/web/collections/feature';
import { CurrentUserStore } from '@shelvio/web/identity/data-access';
import { ThemeModeStore } from '@shelvio/web/shared/theme';
import { AboutLink, ThemeSwitch } from '@shelvio/web/shared/ui';
import { AccountPanel } from './account-panel';
import { ShellLayout } from './shell-layout';

/**
 * The layout route for every signed-in page: the shell with "Moje kolekcje", "Dodaj", the theme switch, the signed-in
 * person's account row and the "O aplikacji" link in the sidebar, and the child route's page as
 * its content. Mount it behind the `signedIn` guard, which loads `CurrentUserStore` first. Later
 * specs fill the remaining slots of `ShellLayout` here.
 */
@Component({
  imports: [
    ShellLayout,
    AddItemButton,
    CollectionsNav,
    ThemeSwitch,
    AccountPanel,
    AboutLink,
    RouterOutlet,
  ],
  selector: 'app-signed-in-shell',
  template: `
    <app-shell-layout>
      <app-collections-nav shellNav />
      <app-add-item-button shellAdd />
      <app-add-item-button shellFab fab />
      <ng-container shellAccount>
        <app-theme-switch [mode]="themeMode.mode()" (modeChange)="themeMode.select($event)" />
        @if (currentUser.me(); as me) {
          <app-account-panel [me]="me" (signOut)="currentUser.signOut()" />
        }
        <app-about-link />
      </ng-container>
      <router-outlet />
    </app-shell-layout>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }
  `,
})
export class SignedInShell {
  protected readonly currentUser = inject(CurrentUserStore);
  protected readonly themeMode = inject(ThemeModeStore);
}
