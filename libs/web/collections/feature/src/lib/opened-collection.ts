import { Directive, inject, InjectionToken, input, type Signal } from '@angular/core';
import type { Collection } from '@shelvio/shared/contracts';

const OPENED_COLLECTION = new InjectionToken<Signal<Collection>>('OPENED_COLLECTION');

/**
 * Hands the collection a `collections/:collectionId` route shows to the pages in its outlet, and
 * to the outlets below them (the settings tabs). Put on the outlet only once the collection is
 * found, so the pages always have one.
 */
@Directive({
  selector: 'router-outlet[appOpenedCollection]',
  providers: [
    { provide: OPENED_COLLECTION, useFactory: () => inject(OpenedCollection).collection },
  ],
})
export class OpenedCollection {
  readonly collection = input.required<Collection>({ alias: 'appOpenedCollection' });
}

/** The collection the page's route shows, as `CollectionsStore` now has it (after a rename, say). */
export const injectOpenedCollection = (): Signal<Collection> => inject(OPENED_COLLECTION);
