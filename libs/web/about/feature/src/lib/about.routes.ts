import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';

/**
 * Mount at `ABOUT_PATH` (`@shelvio/shared/contracts`), outside the `signedIn` guard, with
 * `withComponentInputBinding()` and `data: { rightsContactEmail }`: the address rights holders
 * write to, which differs per deployment.
 */
export const aboutRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./about-page').then((m) => m.AboutPage),
    providers: [
      provideTranslocoScope({ scope: 'about', loader: { pl: () => import('../i18n/pl.json') } }),
    ],
  },
];
