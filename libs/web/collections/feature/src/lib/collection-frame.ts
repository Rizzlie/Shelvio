import { Component, computed, effect, inject, input } from '@angular/core';
import { MatProgressBar } from '@angular/material/progress-bar';
import { Router, RouterOutlet } from '@angular/router';
import { CollectionsStore } from '@shelvio/web/collections/data-access';
import { show404 } from '@shelvio/web/shared/server-data';
import { OpenedCollection } from './opened-collection';

/**
 * The `collections/:collectionId` route's frame around its pages (ADR 0006): a loading indicator
 * until `CollectionsStore` has the list, then the page with the collection from it, or "Nie
 * znaleziono" at the address the person opened when the list has no such collection.
 */
@Component({
  imports: [MatProgressBar, OpenedCollection, RouterOutlet],
  selector: 'app-collection-frame',
  templateUrl: './collection-frame.html',
})
export class CollectionFrame {
  /** From the route's `:collectionId`. */
  readonly collectionId = input.required<string>();

  private readonly collections = inject(CollectionsStore);

  protected readonly opened = computed(() => this.collections.byId(this.collectionId()));
  protected readonly collection = computed(() => {
    const opened = this.opened();
    return opened.state === 'found' ? opened.collection : undefined;
  });

  constructor() {
    const router = inject(Router);
    effect(() => {
      // While a navigation is on its way (away from a deleted collection, say), it decides.
      if (this.opened().state === 'missing' && !router.currentNavigation()) void show404(router);
    });
  }
}
