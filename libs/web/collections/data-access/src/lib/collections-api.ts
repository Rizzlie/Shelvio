/** Where the API serves the signed-in person's collections. */
export const COLLECTIONS_URL = '/api/collections';

/** One collection on the API. */
export const collectionUrl = (id: string) => `${COLLECTIONS_URL}/${encodeURIComponent(id)}`;
