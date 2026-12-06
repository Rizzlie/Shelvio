import { Routes } from '@angular/router';
import { collectionResolver } from '@shelvio/web/collections/data-access';
import { collectionsScope } from './collections-scope';

/**
 * Mount at `collections/:collectionId` inside the signed-in shell, with
 * `withComponentInputBinding()` and `paramsInheritanceStrategy: 'always'`: every page below gets
 * the resolved collection as its `collection` input. An inaccessible collection fails the
 * navigation with a 404, which the app shows as "Nie znaleziono".
 */
export const collectionRoutes: Routes = [
  {
    path: '',
    resolve: { collection: collectionResolver },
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
