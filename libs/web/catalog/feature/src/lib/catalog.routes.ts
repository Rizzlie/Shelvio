import type { Routes } from '@angular/router';
import { ItemStore } from '@shelvio/web/catalog/data-access';
import { catalogScope } from './catalog-scope';
import { confirmDiscard } from './unsaved-changes';

/**
 * Mount at `add` inside the signed-in shell, with `withComponentInputBinding()`: "Dodaj pozycję"
 * reads the context it was opened from (`collection`, `itemType`, `ownershipStatus`) from its
 * query parameters, and adds items through its own `ItemStore`.
 */
export const addItemRoutes: Routes = [
  {
    path: '',
    providers: [catalogScope, ItemStore],
    canDeactivate: [confirmDiscard],
    loadComponent: () => import('./add-item-page/add-item-page').then((m) => m.AddItemPage),
  },
];

/**
 * Mount at `items/:itemId` inside the signed-in shell, with `withComponentInputBinding()`: the
 * item's page and, at `edit`, "Edytuj pozycję", which share one `ItemStore` (ADR 0006).
 * `ItemFrame` opens the item in it each time the item is opened and shows a loading indicator
 * until it has loaded; a save writes the API's answer into the store, so the page shows it at
 * once. An inaccessible item shows "Nie znaleziono" at the address opened.
 */
export const itemRoutes: Routes = [
  {
    path: '',
    providers: [catalogScope, ItemStore],
    loadComponent: () => import('./item-frame/item-frame').then((m) => m.ItemFrame),
    children: [
      {
        path: '',
        loadComponent: () => import('./item-page/item-page').then((m) => m.ItemPage),
      },
      {
        path: 'edit',
        canDeactivate: [confirmDiscard],
        loadComponent: () => import('./edit-item-page/edit-item-page').then((m) => m.EditItemPage),
      },
    ],
  },
];
