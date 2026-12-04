import { provideTranslocoScope } from '@jsverse/transloco';

/**
 * The `collections` translation scope, loaded lazily. Routes provide it for their pages; the
 * sidebar entry and the dialogs provide it themselves, because they render outside those routes.
 */
export const collectionsScope = provideTranslocoScope({
  scope: 'collections',
  loader: { pl: () => import('../i18n/pl.json') },
});
