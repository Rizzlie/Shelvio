import { Component, computed, effect, inject, input, linkedSignal, type Signal } from '@angular/core';
import { MatProgressBar } from '@angular/material/progress-bar';
import { Router, RouterOutlet } from '@angular/router';
import type { Collection } from '@shelvio/shared/contracts';
import { CollectionsStore } from '@shelvio/web/collections/data-access';
import { show404 } from '@shelvio/web/shared/server-data';

/**
 * The `collections/:collectionId` route's frame around its pages (ADR 0006): a loading indicator
 * until `CollectionsStore` has the list, then the page with the collection from it, or "Nie
 * znaleziono" at the address the person opened when the list has no such collection.
 */
@Component({
  imports: [MatProgressBar, RouterOutlet],
  selector: 'app-collection-frame',
  templateUrl: './collection-frame.html',
})
export class CollectionFrame {
  /** From the route's `:collectionId`. */
  readonly collectionId = input.required<string>();

  private readonly collections = inject(CollectionsStore);

  protected readonly opened = computed(() => this.collections.byId(this.collectionId()));
  protected readonly found = computed(() => {
    const opened = this.opened();
    return opened.state === 'found' ? opened.collection : undefined;
  });

  /**
   * The collection for the pages below, as the store now has it (after a rename, say). They
   * render only once it is found, so it is always there for them; once it is gone (a deletion),
   * the last one stands while they go away.
   */
  readonly collection: Signal<Collection> = linkedSignal<Collection | undefined, Collection>({
    source: this.found,
    // Never `undefined` when read: the pages that read it exist only after it was found.
    computation: (found, previous) => (found ?? previous?.value)!,
  });

  constructor() {
    const router = inject(Router);
    effect(() => {
      // While a navigation is on its way (away from a deleted collection, say), it decides.
      if (this.opened().state === 'missing' && !router.currentNavigation()) void show404(router);
    });
  }
}

/** The collection the page's route shows, from the `CollectionFrame` around the page. */
export const injectOpenedCollection = (): Signal<Collection> => inject(CollectionFrame).collection;
