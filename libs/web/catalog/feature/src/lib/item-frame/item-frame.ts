import { Component, computed, inject, input, type Signal } from '@angular/core';
import { MatProgressBar } from '@angular/material/progress-bar';
import { RouterOutlet } from '@angular/router';
import type { Item } from '@shelvio/shared/contracts';
import { ItemStore, showItemCollection } from '@shelvio/web/catalog/data-access';

/**
 * The `items/:itemId` route's frame around the item's page and "Edytuj pozycję" (ADR 0006): it
 * opens the item in the route's `ItemStore` each time the item is opened, shows a loading
 * indicator until the store holds it, then the page, which reads it with `injectOpenedItem()`.
 * An unknown, deleted or someone else's item becomes "Nie znaleziono" in the store. While the
 * frame is on screen, "Dodaj" starts from the item's collection.
 */
@Component({
  imports: [MatProgressBar, RouterOutlet],
  selector: 'app-item-frame',
  templateUrl: './item-frame.html',
})
export class ItemFrame {
  /** From the route's `:itemId`. */
  readonly itemId = input.required<string>();

  private readonly store = inject(ItemStore);

  /** Whether the store holds the item at this address (and not still the one opened before). */
  protected readonly loaded = computed(() => this.store.item()?.id === this.itemId());

  constructor() {
    this.store.forItem(this.itemId);
    // "Dodaj" starts from the item's collection while it is on screen.
    showItemCollection(computed(() => this.store.item()?.collection.id));
  }
}

/**
 * The item `ItemFrame` opened, for a page under it: the frame renders its pages only once the
 * item has loaded, so anywhere else this throws. Call in the page's injection context.
 */
export function injectOpenedItem(): Signal<Item> {
  const store = inject(ItemStore);
  return computed(() => {
    const item = store.item();
    if (!item) throw new Error('No item loaded: read it only in a page under ItemFrame');
    return item;
  });
}
