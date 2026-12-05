import { CREATOR_LIMITS, CreditRole } from '@shelvio/shared/contracts';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { enumCheck, primaryId, textEnum, timestamps } from '../../columns';
import { trimmedText } from './columns';
import { items } from './items';

/**
 * People and bands credited on items, shared by every collection: nobody owns a creator, so
 * users can't rename one (operators can). No soft delete: a creator no item credits any more is
 * removed by a daily job.
 */
export const creators = pgTable(
  'creators',
  {
    id: primaryId(),
    /** Unicode NFC, trimmed, whitespace runs collapsed. */
    name: text().notNull(),
    /** How the creator sorts ("Tokarczuk, Olga", "Beatles"), when it differs from the name. */
    sortName: text(),
    /**
     * The name and the sort name, lowercased and unaccented as Postgres' `unaccent` does, on
     * separate lines, so a search matches either but never across them. Catalog writes it with
     * the names; the trigram index serves the autocomplete's substring search.
     */
    searchText: text().notNull(),
    openlibraryAuthorKey: text(),
    discogsArtistId: integer(),
    musicbrainzArtistId: uuid(),
    ...timestamps(),
  },
  (t) => [
    index('creators_search_text_idx').using('gin', t.searchText.op('gin_trgm_ops')),
    uniqueIndex('creators_openlibrary_author_key_key')
      .on(t.openlibraryAuthorKey)
      .where(sql`${t.openlibraryAuthorKey} IS NOT NULL`),
    uniqueIndex('creators_discogs_artist_id_key')
      .on(t.discogsArtistId)
      .where(sql`${t.discogsArtistId} IS NOT NULL`),
    uniqueIndex('creators_musicbrainz_artist_id_key')
      .on(t.musicbrainzArtistId)
      .where(sql`${t.musicbrainzArtistId} IS NOT NULL`),
    check('creators_name_check', trimmedText(t.name, CREATOR_LIMITS.name)),
    check('creators_sort_name_check', trimmedText(t.sortName, CREATOR_LIMITS.name)),
  ],
);

/**
 * Who is credited on an item, in what role, in the printed order (`position` counts from 0
 * within the item's credits). A creator appears at most once per item; which roles an item type
 * may credit is Catalog's rule. Credits go with their item.
 */
export const itemCredits = pgTable(
  'item_credits',
  {
    itemId: uuid()
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    creatorId: uuid()
      .notNull()
      .references(() => creators.id),
    role: textEnum(CreditRole.options).notNull(),
    position: smallint().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.itemId, t.creatorId] }),
    unique('item_credits_item_id_role_position_key').on(t.itemId, t.role, t.position),
    // Finds a creator's items (rename, merge, the orphan-creator job).
    index('item_credits_creator_id_idx').on(t.creatorId),
    enumCheck('item_credits_role_check', t.role, CreditRole.options),
    check('item_credits_position_check', sql`${t.position} >= 0`),
  ],
);
