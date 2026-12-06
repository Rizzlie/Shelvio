import * as z from 'zod';

/*
 * Shelves and tags: how an Owner organises one collection's items. An item stands on at most
 * one shelf and carries any number of tags; both belong to the item's collection.
 */

/** Limits the contracts and the database check. */
export const ORGANISATION_LIMITS = {
  /** Characters in a shelf's or a tag's name. */
  name: 50,
} as const;

/** A shelf's or a tag's name as typed: trimmed, then 1–50 characters, unique ignoring case. */
export const OrganisationName = z.string().trim().min(1).max(ORGANISATION_LIMITS.name);
