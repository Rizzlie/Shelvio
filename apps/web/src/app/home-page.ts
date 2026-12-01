import { Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { CurrentUserStore } from '@shelvio/web/identity/data-access';

/**
 * The signed-in landing page until the app shell (ticket 17) replaces it: who is signed in, and a
 * temporary "Wyloguj" until the sidebar has one.
 */
@Component({
  imports: [MatButton, TranslocoPipe],
  selector: 'app-home-page',
  template: `
    <main>
      <h1>{{ currentUser.me()?.name ?? currentUser.me()?.email }}</h1>
      <button mat-stroked-button type="button" (click)="currentUser.signOut()">
        {{ 'shared.signOut' | transloco }}
      </button>
    </main>
  `,
  styles: `
    main {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 16px;
      padding: 24px 16px;
    }

    h1 {
      margin: 0;
      font: var(--mat-sys-headline-small);
      color: var(--mat-sys-on-surface);
      overflow-wrap: anywhere;
    }
  `,
})
export class HomePage {
  protected readonly currentUser = inject(CurrentUserStore);
}
