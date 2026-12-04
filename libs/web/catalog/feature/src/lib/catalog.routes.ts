import type { Routes } from '@angular/router';
import { itemResolver } from '@shelvio/web/catalog/data-access';
import { catalogScope } from './catalog-scope';

/**
 * Mount at `add` inside the signed-in shell, with `withComponentInputBinding()`: "Dodaj pozycję"
 * reads the context it was opened from (`collection`, `itemType`, `ownershipStatus`) from its
 * query parameters.
 */
export const addItemRoutes: Routes = [
  {
    path: '',
    providers: [catalogScope],
    loadComponent: () => import('./add-item-page/add-item-page').then((m) => m.AddItemPage),
  },
];

/**
 * Mount at `items/:itemId` inside the signed-in shell, with `withComponentInputBinding()`: the
 * page gets the resolved item as its `item` input. An inaccessible item fails the navigation
 * with a 404, which the app shows as "Nie znaleziono".
 */
export const itemRoutes: Routes = [
  {
    path: '',
    resolve: { item: itemResolver },
    providers: [catalogScope],
    loadComponent: () => import('./item-page/item-page').then((m) => m.ItemPage),
  },
];
