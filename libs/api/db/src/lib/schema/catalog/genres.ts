import { ItemType } from '@shelvio/shared/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { enumCheck, primaryId, textEnum } from '../../columns';
import { items } from './items';

/**
 * Each item type's fixed, flat list of genres (map ticket 06). Migrations alone seed and change
 * it; there is no admin UI and no timestamps. A genre is never deleted: a migration either merges
 * it into another (repointing `item_genres`) or retires it, which hides it from the picker while
 * items keep it.
 */
export const genres = pgTable(
  'genres',
  {
    id: primaryId(),
    /** Stable English key ("crime-thriller"), which metadata lookups suggest genres by. */
    slug: text().notNull(),
    itemType: textEnum(ItemType.options).notNull(),
    /** The display name; Polish is the only language for now. */
    namePl: text().notNull(),
    /** Where the genre stands in its type's list, from 1. */
    sortOrder: smallint().notNull(),
    retired: boolean().notNull().default(false),
  },
  (t) => [
    unique('genres_item_type_slug_key').on(t.itemType, t.slug),
    unique('genres_item_type_sort_order_key').on(t.itemType, t.sortOrder),
    enumCheck('genres_item_type_check', t.itemType, ItemType.options),
    check('genres_slug_check', sql`${t.slug} ~ '^[a-z]+(-[a-z]+)*$'`),
    check('genres_name_pl_check', sql`${t.namePl} = btrim(${t.namePl}) AND ${t.namePl} <> ''`),
    check('genres_sort_order_check', sql`${t.sortOrder} >= 1`),
  ],
);

/**
 * The genres an item is classified with, in no order. That a genre belongs to the item's type
 * is Catalog's rule. The links go with their item.
 */
export const itemGenres = pgTable(
  'item_genres',
  {
    itemId: uuid()
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    genreId: uuid()
      .notNull()
      .references(() => genres.id),
  },
  (t) => [
    primaryKey({ columns: [t.itemId, t.genreId] }),
    // Finds a genre's items (merges, the browse filter).
    index('item_genres_genre_id_idx').on(t.genreId),
  ],
);
