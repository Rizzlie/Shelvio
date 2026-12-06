import { Component, computed, inject, input } from '@angular/core';
import { MatTabLink, MatTabNav, MatTabNavPanel } from '@angular/material/tabs';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { CollectionsStore } from '@shelvio/web/collections/data-access';

/**
 * The settings tabs, each a child route; only the active tab's content is shown. `mvp-sharing`
 * adds "Osoby" and "Zaproszenia" and picks the tabs by role.
 */
const TABS = [
  { path: 'general', label: marker('settings.tabs.general', undefined, 'collections') },
  { path: 'organisation', label: marker('settings.tabs.organisation', undefined, 'collections') },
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
  templateUrl: './collection-settings-page.html',
  styleUrl: './collection-settings-page.scss',
})
export class CollectionSettingsPage {
  /** From the route's `:collectionId`. */
  readonly collectionId = input.required<string>();

  private readonly collections = inject(CollectionsStore);

  /**
   * As the sidebar now knows it, so a rename shows in the title at once. `CollectionFrame`
   * renders this page only once the collection is on the list, so it is always there.
   */
  protected readonly collection = computed(() => this.collections.collection(this.collectionId()));
  protected readonly tabs = TABS;
}
