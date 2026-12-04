import { Component, computed, inject, input } from '@angular/core';
import { MatTabLink, MatTabNav, MatTabNavPanel } from '@angular/material/tabs';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { Collection } from '@shelvio/shared/contracts';
import { CollectionsStore } from '@shelvio/web/collections/data-access';

/**
 * The settings tabs, each a child route; only the active tab's content is shown. Ticket 06 adds
 * "Półki i tagi"; `mvp-sharing` adds "Osoby" and "Zaproszenia" and picks the tabs by role.
 */
const TABS = [
  { path: 'general', label: marker('settings.tabs.general', undefined, 'collections') },
] as const;

/** "Ustawienia kolekcji": the collection's name as the title, and its settings in tabs. */
@Component({
  imports: [
    MatTabLink,
    MatTabNav,
    MatTabNavPanel,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    TranslocoDirective,
  ],
  selector: 'app-collection-settings-page',
  template: `
    <ng-container *transloco="let t; prefix: 'collections'">
      <header>
        <h1>{{ current().name }}</h1>
        <p>{{ t('settings.subtitle') }}</p>
      </header>
      <nav mat-tab-nav-bar mat-stretch-tabs="false" [tabPanel]="panel">
        @for (tab of tabs; track tab.path) {
          <a
            mat-tab-link
            [routerLink]="tab.path"
            routerLinkActive
            #link="routerLinkActive"
            [active]="link.isActive"
          >
            {{ t(tab.label) }}
          </a>
        }
      </nav>
      <mat-tab-nav-panel #panel>
        <router-outlet />
      </mat-tab-nav-panel>
    </ng-container>
  `,
  styles: `
    header {
      margin-bottom: 16px;
    }

    h1 {
      margin: 0;
      overflow-wrap: anywhere;
      font: var(--mat-sys-headline-medium);
      color: var(--mat-sys-on-surface);
    }

    p {
      margin: 4px 0 0;
      font: var(--mat-sys-title-medium);
      color: var(--mat-sys-on-surface-variant);
    }

    mat-tab-nav-panel {
      display: block;
      padding-top: 24px;
    }
  `,
})
export class CollectionSettingsPage {
  /** From the collection route's resolver. */
  readonly collection = input.required<Collection>();

  private readonly collections = inject(CollectionsStore);

  /** The collection as the sidebar now knows it, so a rename shows in the title at once. */
  protected readonly current = computed(() => this.collections.latest(this.collection()));
  protected readonly tabs = TABS;
}
