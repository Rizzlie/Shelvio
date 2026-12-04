/**
 * Router commands for a collection's pages. The collection route is the one invitation links will
 * use (`mvp-sharing`), so it stays stable when `mvp-browse` replaces the page behind it.
 */
export const collectionLink = (id: string) => ['/collections', id] as const;

export const collectionSettingsLink = (id: string) => [...collectionLink(id), 'settings'] as const;
