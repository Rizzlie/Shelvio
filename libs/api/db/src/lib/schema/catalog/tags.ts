import { ORGANISATION_LIMITS } from '@shelvio/shared/contracts';
import { sql } from 'drizzle-orm';
import { check, index, pgTable, primaryKey, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { primaryId, timestamps } from '../../columns';
import { collections } from '../collections';
import { trimmedText } from './columns';
import { items } from './items';

/**
 * Free labels, per collection. Hard-deleted (ADR-0003), taking their links with them. Tags go
 * with their collection when it is hard-deleted (account deletion).
 */
export const tags = pgTable(
  'tags',
  {
    id: primaryId(),
    collectionId: uuid()
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
    /** Trimmed, 1–50 characters, unique in the collection ignoring case. */
    name: text().notNull(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('tags_collection_id_name_key').on(t.collectionId, sql`lower(${t.name})`),
    check('tags_name_check', trimmedText(t.name, ORGANISATION_LIMITS.name)),
  ],
);

/**
 * The tags an item carries, in no order. That a tag belongs to the item's collection is
 * Catalog's rule. A link goes with its item and with its tag.
 */
export const itemTags = pgTable(
  'item_tags',
  {
    itemId: uuid()
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    tagId: uuid()
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.itemId, t.tagId] }),
    // Finds a tag's items (the counts, the browse filter, the cascade).
    index('item_tags_tag_id_idx').on(t.tagId),
  ],
);
