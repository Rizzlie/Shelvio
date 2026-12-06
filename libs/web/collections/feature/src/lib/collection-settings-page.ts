import { Component } from '@angular/core';
import { MatTabLink, MatTabNav, MatTabNavPanel } from '@angular/material/tabs';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { injectOpenedCollection } from './opened-collection';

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
  /** As the sidebar now knows it, so a rename shows in the title at once. */
  protected readonly collection = injectOpenedCollection();
  protected readonly tabs = TABS;
}
