import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CurrentUserStore } from '@shelvio/web/identity/data-access';
import { ThemeModeStore } from '@shelvio/web/shared/theme';
import { ThemeSwitch } from '@shelvio/web/shared/ui';
import { AccountPanel } from './account-panel';
import { ShellLayout } from './shell-layout';

/**
 * The layout route for every signed-in page: the shell with the theme switch and the signed-in
 * person's account row in the sidebar, and the child route's page as its content. Mount it
 * behind the `signedIn` guard, which loads `CurrentUserStore` first. Later specs fill the
 * remaining slots of `ShellLayout` here.
 */
@Component({
  imports: [ShellLayout, ThemeSwitch, AccountPanel, RouterOutlet],
  selector: 'app-signed-in-shell',
  template: `
    <app-shell-layout>
      <ng-container shellAccount>
        <app-theme-switch [mode]="themeMode.mode()" (modeChange)="themeMode.select($event)" />
        @if (currentUser.me(); as me) {
          <app-account-panel [me]="me" (signOut)="currentUser.signOut()" />
        }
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
