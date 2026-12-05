import type { Routes } from '@angular/router';
import { itemResolver } from '@shelvio/web/catalog/data-access';
import { catalogScope } from './catalog-scope';
import { confirmDiscard } from './unsaved-changes';

/**
 * Mount at `add` inside the signed-in shell, with `withComponentInputBinding()`: "Dodaj pozycję"
 * reads the context it was opened from (`collection`, `itemType`, `ownershipStatus`) from its
 * query parameters.
 */
export const addItemRoutes: Routes = [
  {
    path: '',
    providers: [catalogScope],
    canDeactivate: [confirmDiscard],
    loadComponent: () => import('./add-item-page/add-item-page').then((m) => m.AddItemPage),
  },
];

/**
 * Mount at `items/:itemId` inside the signed-in shell, with `withComponentInputBinding()`: the
 * item's page and, at `edit`, "Edytuj pozycję". Each gets the item as its `item` input, resolved
 * afresh on every visit, so the page shows an edit as soon as it is saved. An inaccessible item
 * fails the navigation with a 404, which the app shows as "Nie znaleziono".
 */
export const itemRoutes: Routes = [
  {
    path: '',
    providers: [catalogScope],
    children: [
      {
        path: '',
        resolve: { item: itemResolver },
        loadComponent: () => import('./item-page/item-page').then((m) => m.ItemPage),
      },
      {
        path: 'edit',
        resolve: { item: itemResolver },
        canDeactivate: [confirmDiscard],
        loadComponent: () => import('./edit-item-page/edit-item-page').then((m) => m.EditItemPage),
      },
    ],
  },
];
