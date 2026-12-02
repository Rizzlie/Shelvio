import { BreakpointObserver } from '@angular/cdk/layout';
import { NgTemplateOutlet } from '@angular/common';
import { Component, inject, linkedSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatSidenav, MatSidenavContainer, MatSidenavContent } from '@angular/material/sidenav';
import { NavigationEnd, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter, map } from 'rxjs';

/** Below this width (design-system "Mobile") the sidebar becomes a drawer and Dodaj a FAB. */
const handsetQuery = '(max-width: 767.98px)';

/**
 * The signed-in frame (UI brief "App shell"): a left sidebar beside the content on a desktop, a
 * drawer behind a menu button on a phone, and a top bar. It has no state of its own beyond the
 * drawer; what fills it comes in through these content slots:
 *
 * - `[shellNav]`: the sidebar's navigation ("Wszystko", "Lista życzeń", "Moje kolekcje",
 *   "Udostępnione mi"; filled by `mvp-browse`, `mvp-catalog` and `mvp-sharing`).
 * - `[shellAccount]`: the sidebar's bottom area (theme switch, account row).
 * - `[shellSearch]`: the top-bar search (`mvp-browse`).
 * - `[shellAdd]`: the top-bar "Dodaj" button, desktop only (`mvp-catalog`).
 * - `[shellFab]`: the floating "Dodaj" button, phone only (`mvp-catalog`).
 * - everything else: the page.
 */
@Component({
  imports: [
    MatSidenavContainer,
    MatSidenav,
    MatSidenavContent,
    MatIconButton,
    MatIcon,
    NgTemplateOutlet,
    TranslocoPipe,
  ],
  selector: 'app-shell-layout',
  host: { '[class.handset]': 'handset()' },
  template: `
    <!-- In the sidebar, and in the top bar while the sidebar is a closed drawer. -->
    <ng-template #wordmark>
      <span class="wordmark">{{ 'shared.wordmark' | transloco }}</span>
    </ng-template>
    <mat-sidenav-container>
      <mat-sidenav
        [mode]="handset() ? 'over' : 'side'"
        [opened]="!handset() || menuOpen()"
        (openedChange)="menuOpen.set($event)"
      >
        <div class="sidebar">
          <ng-container [ngTemplateOutlet]="wordmark" />
          <div class="nav"><ng-content select="[shellNav]" /></div>
          <div class="account"><ng-content select="[shellAccount]" /></div>
        </div>
      </mat-sidenav>
      <mat-sidenav-content>
        <header>
          @if (handset()) {
            <button
              mat-icon-button
              type="button"
              [attr.aria-label]="'shared.shell.openMenu' | transloco"
              (click)="menuOpen.set(true)"
            >
              <mat-icon fontIcon="menu" />
            </button>
            <ng-container [ngTemplateOutlet]="wordmark" />
          }
          <div class="search"><ng-content select="[shellSearch]" /></div>
          <div class="add" [hidden]="handset()"><ng-content select="[shellAdd]" /></div>
        </header>
        <main><ng-content /></main>
        <div class="fab" [hidden]="!handset()"><ng-content select="[shellFab]" /></div>
      </mat-sidenav-content>
    </mat-sidenav-container>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }

    mat-sidenav-container {
      height: 100%;
      background: var(--mat-sys-background);
    }

    mat-sidenav {
      width: 260px;
      border-right: 1px solid var(--mat-sys-outline-variant);
      /* Material rounds the drawer's open edge; the shell is flat with a hairline (theme). */
      border-radius: 0;
      background: var(--mat-sys-surface-container);
    }

    .sidebar {
      display: flex;
      flex-direction: column;
      gap: 24px;
      box-sizing: border-box;
      min-height: 100%;
      padding: 20px 16px;
    }

    .wordmark {
      font: var(--mat-sys-headline-small);
      color: var(--mat-sys-primary);
    }

    .nav {
      flex: 1;
    }

    .account {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    header {
      position: sticky;
      top: 0;
      z-index: 1;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px 16px;
      padding: 12px 32px;
      background: var(--mat-sys-background);
    }

    .search {
      flex: 1;
      min-width: 0;
    }

    main {
      padding: 8px 32px 32px;
    }

    .fab {
      position: fixed;
      right: 16px;
      bottom: 16px;
    }

    /*
     * Projected content can't sit in an @if, so the desktop-only and phone-only slots use the
     * hidden attribute instead, which must win over the display set on them above.
     */
    [hidden] {
      display: none !important;
    }

    :host(.handset) {
      header {
        padding: 8px 16px;
      }

      .search {
        flex-basis: 100%;
        order: 1;
      }

      .search:empty {
        display: none;
      }

      main {
        padding: 8px 16px 88px;
      }
    }
  `,
})
export class ShellLayout {
  protected readonly handset = toSignal(
    inject(BreakpointObserver)
      .observe(handsetQuery)
      .pipe(map((state) => state.matches)),
    { requireSync: true },
  );

  private readonly navigated = toSignal(
    inject(Router).events.pipe(filter((event) => event instanceof NavigationEnd)),
  );

  /** The phone drawer; closed again on every navigation. */
  protected readonly menuOpen = linkedSignal({ source: this.navigated, computation: () => false });
}
