import { Routes } from '@angular/router';
import { ABOUT_PATH, NO_ACCESS_PATH } from '@shelvio/shared/contracts';
import { SIGN_IN_PATH, signedIn } from '@shelvio/web/identity/data-access';

/** A router path is the URL path without its leading `/`. */
const routePath = (urlPath: string) => urlPath.slice(1);

/**
 * Public: sign-in, no access, "O aplikacji" and 404. Everything under the guarded `''` route needs a signed-in
 * person; an address none of these match is the 404, signed in or not.
 */
export const appRoutes: Routes = [
  {
    path: routePath(SIGN_IN_PATH),
    loadChildren: () => import('@shelvio/web/identity/feature').then((m) => m.signInRoutes),
  },
  {
    path: routePath(NO_ACCESS_PATH),
    loadChildren: () => import('@shelvio/web/identity/feature').then((m) => m.noAccessRoutes),
  },
  {
    path: routePath(ABOUT_PATH),
    loadChildren: () => import('@shelvio/web/about/feature').then((m) => m.aboutRoutes),
  },
  {
    path: '',
    canActivate: [signedIn],
    loadComponent: () => import('@shelvio/web/shell').then((m) => m.SignedInShell),
    children: [
      // The landing route shows the empty shell until `mvp-browse` makes it "Wszystko".
      { path: '', pathMatch: 'full', children: [] },
      {
        path: 'collections/:collectionId',
        loadChildren: () =>
          import('@shelvio/web/collections/feature').then((m) => m.collectionRoutes),
      },
      {
        path: 'add',
        loadChildren: () => import('@shelvio/web/catalog/feature').then((m) => m.addItemRoutes),
      },
      {
        path: 'items/:itemId',
        loadChildren: () => import('@shelvio/web/catalog/feature').then((m) => m.itemRoutes),
      },
    ],
  },
  {
    path: '**',
    loadChildren: () => import('@shelvio/web/not-found/feature').then((m) => m.notFoundRoutes),
  },
];
