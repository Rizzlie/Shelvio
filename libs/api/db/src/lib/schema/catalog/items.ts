import {
  Currency,
  ITEM_LIMITS,
  ItemType,
  OwnershipStatus,
  Priority,
} from '@shelvio/shared/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { enumCheck, primaryId, textEnum, timestamps } from '../../columns';
import { collections } from '../collections';
import { users } from '../identity';
import { images } from '../images';
import { trimmedText } from './columns';
import { shelves } from './shelves';

/**
 * Every item, whatever its type: the fields all types share (ADR-0002). Each item has exactly one
 * row in the details table of its type, keyed by the same id. Deleting an item only marks it
 * (ADR-0003); the indexes serving reads are partial on live rows. Items go with their collection
 * when it is hard-deleted (account deletion).
 */
export const items = pgTable(
  'items',
  {
    id: primaryId(),
    collectionId: uuid()
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
    itemType: textEnum(ItemType.options).notNull(),
    title: text().notNull(),
    ownershipStatus: textEnum(OwnershipStatus.options).notNull(),
    /** Kept when an item becomes owned; shown only for wanted items. */
    priority: textEnum(Priority.options),
    rating: smallint(),
    consumed: boolean().notNull().default(false),
    purchaseDate: date({ mode: 'string' }),
    purchasePriceMinor: integer(),
    purchaseCurrency: textEnum(Currency.options),
    notes: text(),
    /** The shelf the item stands on, in its own collection (Catalog's rule); none when deleted. */
    shelfId: uuid().references(() => shelves.id, { onDelete: 'set null' }),
    /** The cover copied from a metadata source (Media's image); the person can't change it. */
    coverImageId: uuid().references(() => images.id),
    /** The person's photo of their copy (Media's image), on one item at most. */
    photoImageId: uuid().references(() => images.id),
    /**
     * Lowercased, unaccented text of the item's searchable fields, kept by Catalog on every
     * change. Nothing queries it until `mvp-browse` adds search and its trigram index.
     */
    searchText: text().notNull(),
    ...timestamps(),
    createdByUserId: uuid()
      .notNull()
      .references(() => users.id),
    updatedByUserId: uuid()
      .notNull()
      .references(() => users.id),
    deletedAt: timestamp({ withTimezone: true }),
    deletedByUserId: uuid().references(() => users.id),
  },
  (t) => [
    // The target of the details tables' composite foreign keys.
    unique('items_id_item_type_key').on(t.id, t.itemType),
    index('items_collection_id_idx')
      .on(t.collectionId, t.id)
      .where(sql`${t.deletedAt} IS NULL`),
    // Serves the shelf's item count and the `SET NULL` when a shelf is deleted.
    index('items_shelf_id_idx')
      .on(t.shelfId)
      .where(sql`${t.shelfId} IS NOT NULL`),
    // A photo belongs to one item; deleted items keep theirs (ADR-0003).
    uniqueIndex('items_photo_image_id_key')
      .on(t.photoImageId)
      .where(sql`${t.photoImageId} IS NOT NULL`),
    enumCheck('items_item_type_check', t.itemType, ItemType.options),
    enumCheck('items_ownership_status_check', t.ownershipStatus, OwnershipStatus.options),
    enumCheck('items_priority_check', t.priority, Priority.options),
    enumCheck('items_purchase_currency_check', t.purchaseCurrency, Currency.options),
    check('items_title_check', trimmedText(t.title, ITEM_LIMITS.title)),
    check('items_rating_check', sql`${t.rating} BETWEEN 1 AND 5`),
    check('items_purchase_price_minor_check', sql`${t.purchasePriceMinor} >= 0`),
    check(
      'items_purchase_price_currency_check',
      sql`(${t.purchasePriceMinor} IS NULL) = (${t.purchaseCurrency} IS NULL)`,
    ),
    check(
      'items_notes_check',
      sql`char_length(${t.notes}) <= ${sql.raw(String(ITEM_LIMITS.notes))}`,
    ),
    check('items_deleted_check', sql`(${t.deletedAt} IS NULL) = (${t.deletedByUserId} IS NULL)`),
  ],
);
