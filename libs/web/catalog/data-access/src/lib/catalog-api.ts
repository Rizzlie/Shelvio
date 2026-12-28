import type { DuplicatesQuery } from '@shelvio/shared/contracts';

/** One item on the API. */
export const itemUrl = (id: string) => `/api/items/${encodeURIComponent(id)}`;

/** Where "Mam to" makes a wanted item owned. */
export const markOwnedUrl = (id: string) => `${itemUrl(id)}/mark-owned`;

/** Where "Przenieś" moves an item to another collection. */
export const moveItemUrl = (id: string) => `${itemUrl(id)}/move`;

/** Where an item's photo is set and removed. */
export const itemPhotoUrl = (id: string) => `${itemUrl(id)}/photo`;

/** Where photos are uploaded before they are linked to an item. */
export const photosUrl = '/api/images/photos';

/** A collection's items on the API: the temporary list and where new items are added. */
export const collectionItemsUrl = (collectionId: string) =>
  `/api/collections/${encodeURIComponent(collectionId)}/items`;

/** Creators on the API: the autocomplete's search. */
export const creatorsUrl = '/api/creators';

/** Genres on the API: each item type's list. */
export const genresUrl = '/api/genres';

/** Where Szukaj searches the metadata sources. */
export const lookupSearchUrl = '/api/lookups/search';

/** One candidate, in full, by its reference (`source:sourceId`). */
export const candidateUrl = (ref: string) => `/api/lookups/candidates/${encodeURIComponent(ref)}`;

/** Where a candidate's cover is at its source. */
export const candidateCoverUrl = (ref: string) => `${candidateUrl(ref)}/cover`;

/** The person's items of one edition, by its IDs. */
export const duplicatesUrl = (query: DuplicatesQuery) =>
  `/api/duplicates?${new URLSearchParams(
    Object.entries(query).flatMap(([name, value]) =>
      value === undefined ? [] : [[name, String(value)]],
    ),
  )}`;
