import { Routes } from '@angular/router';
import { collectionsScope } from './collections-scope';

/**
 * Mount at `collections/:collectionId` inside the signed-in shell, with
 * `withComponentInputBinding()` and `paramsInheritanceStrategy: 'always'`: every page below gets
 * `collectionId` as an input and reads the collection from `CollectionsStore`. `CollectionFrame`
 * renders them only once the collection is on the person's list, and shows "Nie znaleziono" when
 * it isn't.
 */
export const collectionRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./collection-frame').then((m) => m.CollectionFrame),
    providers: [collectionsScope],
    children: [
      {
        path: '',
        loadComponent: () => import('./collection-page').then((m) => m.CollectionPage),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./collection-settings-page').then((m) => m.CollectionSettingsPage),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'general' },
          {
            path: 'general',
            loadComponent: () => import('./general-settings').then((m) => m.GeneralSettings),
          },
          {
            path: 'organisation',
            loadComponent: () =>
              import('./organisation/organisation-settings').then((m) => m.OrganisationSettings),
          },
        ],
      },
    ],
  },
];
