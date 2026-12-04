import { provideTranslocoScope } from '@jsverse/transloco';

/** The `catalog` translation scope, loaded lazily by the catalog routes. */
export const catalogScope = provideTranslocoScope({
  scope: 'catalog',
  loader: { pl: () => import('../i18n/pl.json') },
});
