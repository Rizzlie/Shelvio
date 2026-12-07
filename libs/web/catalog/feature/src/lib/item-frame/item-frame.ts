import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  computed,
  effect,
  ErrorHandler,
  inject,
  input,
  type Signal,
} from '@angular/core';
import { MatProgressBar } from '@angular/material/progress-bar';
import { Router, RouterOutlet } from '@angular/router';
import type { Item } from '@shelvio/shared/contracts';
import { ItemStore } from '@shelvio/web/catalog/data-access';
import { show404 } from '@shelvio/web/shared/server-data';

/**
 * The `items/:itemId` route's frame around the item's page and "Edytuj pozycję" (ADR 0006): it
 * opens the item in the route's `ItemStore` each time the item is opened, shows a loading
 * indicator until the store's answer for it is in, then the page, which reads it with
 * `injectOpenedItem()`. An unknown, deleted or someone else's item shows "Nie znaleziono" at the
 * address opened; any other failure leaves the frame empty and reaches the app's error handler.
 * Both happen only while the frame is shown: the route keeps the store after the item is left, so
 * an answer that arrives later must not take over the page the person went to.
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

  /**
   * Whether the store holds the item at this address, answered for this opening: not the item
   * opened before, nor its last answer while a reopened item is asked for again.
   */
  protected readonly loaded = computed(
    () => this.store.item()?.id === this.itemId() && !this.store.itemLoading(),
  );
  /** Whether the last answer failed; not while the item is asked for again. */
  protected readonly failed = computed(
    () => this.store.itemError() !== undefined && !this.store.itemLoading(),
  );

  constructor() {
    this.store.forItem(this.itemId);

    // A 404 is "Nie znaleziono" (unless a navigation away is on its way, which decides); anything
    // else is reported like any failure no one handled. Only this opening's answer counts: the
    // store keeps the last opening's error until it has been asked again and while it is (a
    // once-missing item that is there now, say), so wait for a request of this opening to end.
    const errorHandler = inject(ErrorHandler);
    const router = inject(Router);
    let asked = false;
    effect(() => {
      const error = this.store.itemError();
      if (this.store.itemLoading()) {
        asked = true;
        return;
      }
      if (!asked || !error) return;
      const notFound = error instanceof HttpErrorResponse && error.status === 404;
      if (!notFound) errorHandler.handleError(error);
      else if (!router.currentNavigation()) void show404(router);
    });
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
