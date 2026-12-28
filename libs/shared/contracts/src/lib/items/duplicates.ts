import * as z from 'zod';
import { OwnershipStatus } from './item-fields';

/*
 * Duplicates (map ticket 13): items the person already has or wants that are the same edition,
 * told by its identifiers only, never by a title or a vinyl barcode, which represses share.
 */

/** The largest release ID the database's `integer` column holds. */
const MAX_INTEGER_ID = 2_147_483_647;

/**
 * What identifies an edition: a book's ISBN-13, a record's release at Discogs or MusicBrainz. An
 * item matching any of those given is a duplicate.
 */
export const EditionIds = z.object({
  /** 13 digits, unhyphenated: what `normaliseIsbn` gives. */
  isbn13: z
    .string()
    .regex(/^\d{13}$/)
    .optional(),
  /** A number, sent as text in the query string. */
  discogsReleaseId: z.coerce.number().int().min(1).max(MAX_INTEGER_ID).optional(),
  musicbrainzReleaseId: z.uuid().optional(),
});
export type EditionIds = z.infer<typeof EditionIds>;

/**
 * `GET /api/duplicates?isbn13=` or `?discogsReleaseId=` / `?musicbrainzReleaseId=`: at least one of
 * them, and the item being edited, which is no duplicate of itself.
 */
export const DuplicatesQuery = EditionIds.extend({ excludeItemId: z.uuid().optional() }).refine(
  (query) => EditionIds.keyof().options.some((id) => query[id] !== undefined),
);
export type DuplicatesQuery = z.infer<typeof DuplicatesQuery>;

/** An item that is the same edition, and the collection it is in. */
export const Duplicate = z.object({
  itemId: z.uuid(),
  title: z.string(),
  collection: z.object({ id: z.uuid(), name: z.string() }),
  ownershipStatus: OwnershipStatus,
});
export type Duplicate = z.infer<typeof Duplicate>;
