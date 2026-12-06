import * as z from 'zod';
import { optional } from './optional';

/*
 * Shelves and tags: how an Owner organises one collection's items. An item stands on at most
 * one shelf and carries any number of tags; both belong to the item's collection.
 */

/** Limits the contracts and the database check. */
export const ORGANISATION_LIMITS = {
  /** Characters in a shelf's or a tag's name. */
  name: 50,
  /** Tags on one item. */
  tagsPerItem: 50,
} as const;

/** A shelf's or a tag's name as typed: trimmed, then 1–50 characters, unique ignoring case. */
export const OrganisationName = z.string().trim().min(1).max(ORGANISATION_LIMITS.name);

/** A shelf as an item shows it. */
export const Shelf = z.object({ id: z.uuid(), name: z.string() });
export type Shelf = z.infer<typeof Shelf>;

/** A tag as an item shows it. */
export const Tag = z.object({ id: z.uuid(), name: z.string() });
export type Tag = z.infer<typeof Tag>;

/** The shelf an item stands on, in its own collection (`organisation.otherCollection`); none is `null`. */
export const ShelfIdInput = optional(z.uuid());

/**
 * The item's tags, any number or none, in no order; a tag given twice counts once. Each must be
 * of the item's collection (`organisation.otherCollection`).
 */
export const TagIdsInput = z
  .array(z.uuid())
  .max(ORGANISATION_LIMITS.tagsPerItem)
  .default([])
  .transform((ids) => [...new Set(ids)]);

/** A shelf or a tag in "Półki i tagi", with how many of the collection's items use it. */
export const OrganisationEntry = z.object({
  id: z.uuid(),
  name: z.string(),
  /** Items that are not deleted. */
  itemCount: z.number().int(),
});
export type OrganisationEntry = z.infer<typeof OrganisationEntry>;

/**
 * `GET /api/collections/{id}/shelves` and `/tags`: the collection's shelves or tags in Polish
 * alphabetical order by name.
 */
export const OrganisationList = z.array(OrganisationEntry);
export type OrganisationList = z.infer<typeof OrganisationList>;

/**
 * `POST /api/collections/{id}/shelves` and `/tags` (create), `PATCH /api/shelves/{id}` and
 * `/api/tags/{id}` (rename). A name taken in the collection, whatever its case, is
 * `shelf.nameTaken` or `tag.nameTaken`.
 */
export const SaveOrganisationEntry = z.object({ name: OrganisationName });
export type SaveOrganisationEntry = z.infer<typeof SaveOrganisationEntry>;

/** The `{id}` of the `/api/shelves/{id}` and `/api/tags/{id}` routes. */
export const OrganisationParams = z.object({ id: z.uuid() });
export type OrganisationParams = z.infer<typeof OrganisationParams>;
