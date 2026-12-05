import * as z from 'zod';

/*
 * Genres: each item type's fixed, flat list (map ticket 06). Only migrations change the lists;
 * a retired genre leaves the picker but stays on the items that have it.
 */

/** Limits the contracts check. */
export const GENRE_LIMITS = {
  /** Genres on one item: more than any type's list holds. */
  perItem: 50,
} as const;

/** A genre as everyone reads it. */
export const Genre = z.object({
  id: z.uuid(),
  /** Stable English key ("crime-thriller"), which metadata lookups suggest genres by. */
  slug: z.string(),
  /** The display name ("Kryminał, sensacja, thriller"). */
  name: z.string(),
});
export type Genre = z.infer<typeof Genre>;

/**
 * The item's genres, any number or none, in no order; a genre given twice counts once. Each
 * must be of the item's type (`item.genreWrongType`).
 */
export const GenreIdsInput = z
  .array(z.uuid())
  .max(GENRE_LIMITS.perItem)
  .default([])
  .transform((ids) => [...new Set(ids)]);
