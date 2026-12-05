import { Component, computed, inject, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import type { Collection, ItemType } from '@shelvio/shared/contracts';
import { ADD_ITEM_PATH, collectionItems, itemLink } from '@shelvio/web/catalog/data-access';
import { collectionSettingsLink, CollectionsStore } from '@shelvio/web/collections/data-access';
import { ROLE_KEYS } from './role-keys';

/** The Material Symbols icon beside each item in the list. */
const TYPE_ICONS = { book: 'menu_book', vinyl: 'album' } as const satisfies Record<
  ItemType,
  string
>;

/**
 * The collection route's page until `mvp-browse` replaces it: the name, the person's role, the
 * settings link, and a plain list of the collection's items, newest first, 50 at a time, each
 * opening its item; an empty collection shows "Ta kolekcja jest pusta". "Dodaj" is the shell's,
 * which opens "Dodaj pozycję" in the collection on screen.
 */
@Component({
  imports: [MatButton, MatIcon, RouterLink, TranslocoDirective],
  selector: 'app-collection-page',
  templateUrl: './collection-page.html',
  styleUrl: './collection-page.scss',
})
export class CollectionPage {
  /** From the route's resolver; an inaccessible collection never gets here (404 instead). */
  readonly collection = input.required<Collection>();

  private readonly collections = inject(CollectionsStore);

  /** The collection as the sidebar now knows it, so a rename shows here without a reload. */
  protected readonly current = computed(() => this.collections.latest(this.collection()));
  protected readonly roleKey = computed(() => ROLE_KEYS[this.current().role]);
  protected readonly settingsLink = computed(() => collectionSettingsLink(this.current().id));

  private readonly collectionId = computed(() => this.collection().id);
  protected readonly items = collectionItems(this.collectionId);
  protected readonly empty = computed(
    () => this.items.loaded() && !this.items.loading() && this.items.items().length === 0,
  );

  protected readonly addPath = ADD_ITEM_PATH;
  protected readonly addContext = computed(() => ({ collection: this.collection().id }));
  protected readonly itemLink = itemLink;
  protected readonly typeIcons = TYPE_ICONS;
}
