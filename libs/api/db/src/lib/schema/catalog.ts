import {
  Binding,
  Currency,
  ITEM_LIMITS,
  ItemType,
  OwnershipStatus,
  Priority,
  ReleaseKind,
  VinylSize,
  VinylSpeed,
} from '@shelvio/shared/contracts';
import { type SQL, sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  char,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { enumCheck, primaryId, textEnum, timestamps } from '../columns';
import { collections } from './collections';
import { users } from './identity';

/**
 * Catalog's tables. Only `@shelvio/api/catalog/domain` reads or writes them; other modules go
 * through its operations.
 */

/** Trimmed, at most `max` characters, and not empty when present. */
const trimmedText = (column: AnyPgColumn, max: number): SQL =>
  sql`${column} = btrim(${column}) AND char_length(${column}) BETWEEN 1 AND ${sql.raw(String(max))}`;

/** A year in the range the contracts accept. */
const yearRange = (column: AnyPgColumn): SQL =>
  sql`${column} BETWEEN ${sql.raw(String(ITEM_LIMITS.minYear))} AND ${sql.raw(String(ITEM_LIMITS.maxYear))}`;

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

/**
 * The details-table key: the item's id plus its type, fixed to `type` by a CHECK, so the
 * composite foreign key guarantees the details match the item's type (ADR-0002).
 */
const detailsKey = <const T extends ItemType>(type: T) => ({
  itemId: uuid().primaryKey(),
  itemType: textEnum([type]).notNull().default(type),
});

const detailsOf = (
  name: string,
  type: ItemType,
  t: { itemId: AnyPgColumn; itemType: AnyPgColumn },
) => [
  check(`${name}_item_type_check`, sql`${t.itemType} = ${sql.raw(`'${type}'`)}`),
  foreignKey({
    name: `${name}_item_fk`,
    columns: [t.itemId, t.itemType],
    foreignColumns: [items.id, items.itemType],
  }).onDelete('cascade'),
];

/** What a book is: one row per book item. External-ID columns are indexed, never unique. */
export const bookDetails = pgTable(
  'book_details',
  {
    ...detailsKey('book'),
    subtitle: text(),
    publisher: text(),
    year: smallint(),
    /** ISO 639-1. */
    language: char({ length: 2 }),
    pageCount: integer(),
    series: text(),
    /** Shown as typed: "1", "IV", "3a". */
    volumeNumber: text(),
    binding: textEnum(Binding.options),
    isbn13: char({ length: 13 }),
    openlibraryEditionId: text(),
    openlibraryWorkId: text(),
    /** The Polish National Library's record id (MARC 009). */
    bnRecordId: text(),
  },
  (t) => [
    ...detailsOf('book_details', 'book', t),
    enumCheck('book_details_binding_check', t.binding, Binding.options),
    check('book_details_subtitle_check', trimmedText(t.subtitle, ITEM_LIMITS.text)),
    check('book_details_publisher_check', trimmedText(t.publisher, ITEM_LIMITS.text)),
    check('book_details_series_check', trimmedText(t.series, ITEM_LIMITS.text)),
    check(
      'book_details_volume_number_check',
      trimmedText(t.volumeNumber, ITEM_LIMITS.volumeNumber),
    ),
    check('book_details_year_check', yearRange(t.year)),
    check('book_details_language_check', sql`${t.language} ~ '^[a-z]{2}$'`),
    check(
      'book_details_page_count_check',
      sql`${t.pageCount} BETWEEN 1 AND ${sql.raw(String(ITEM_LIMITS.maxPageCount))}`,
    ),
    check('book_details_isbn13_check', sql`${t.isbn13} ~ '^[0-9]{13}$'`),
    index('book_details_isbn13_idx').on(t.isbn13),
    index('book_details_openlibrary_edition_id_idx').on(t.openlibraryEditionId),
    index('book_details_openlibrary_work_id_idx').on(t.openlibraryWorkId),
    index('book_details_bn_record_id_idx').on(t.bnRecordId),
  ],
);

/** What a vinyl record is: one row per vinyl item. External-ID columns are indexed, never unique. */
export const vinylDetails = pgTable(
  'vinyl_details',
  {
    ...detailsKey('vinyl'),
    label: text(),
    catalogueNumber: text(),
    /** ISO 3166-1 alpha-2. */
    country: char({ length: 2 }),
    /** This pressing's year. */
    year: smallint(),
    /** The first release's year. */
    originalYear: smallint(),
    discCount: smallint(),
    size: textEnum(VinylSize.options),
    speed: textEnum(VinylSpeed.options),
    releaseKind: textEnum(ReleaseKind.options),
    reissue: boolean().notNull().default(false),
    formatNotes: text(),
    /** EAN or UPC digits. Not an identity: represses share it, so it is never matched on. */
    barcode: text(),
    discogsReleaseId: integer(),
    discogsMasterId: integer(),
    musicbrainzReleaseId: uuid(),
    musicbrainzReleaseGroupId: uuid(),
  },
  (t) => [
    ...detailsOf('vinyl_details', 'vinyl', t),
    enumCheck('vinyl_details_size_check', t.size, VinylSize.options),
    enumCheck('vinyl_details_speed_check', t.speed, VinylSpeed.options),
    enumCheck('vinyl_details_release_kind_check', t.releaseKind, ReleaseKind.options),
    check('vinyl_details_label_check', trimmedText(t.label, ITEM_LIMITS.text)),
    check(
      'vinyl_details_catalogue_number_check',
      trimmedText(t.catalogueNumber, ITEM_LIMITS.catalogueNumber),
    ),
    check('vinyl_details_format_notes_check', trimmedText(t.formatNotes, ITEM_LIMITS.text)),
    check('vinyl_details_country_check', sql`${t.country} ~ '^[A-Z]{2}$'`),
    check('vinyl_details_year_check', yearRange(t.year)),
    check('vinyl_details_original_year_check', yearRange(t.originalYear)),
    check(
      'vinyl_details_disc_count_check',
      sql`${t.discCount} BETWEEN 1 AND ${sql.raw(String(ITEM_LIMITS.maxDiscCount))}`,
    ),
    check(
      'vinyl_details_barcode_check',
      sql`${t.barcode} ~ ${sql.raw(`'^[0-9]{1,${ITEM_LIMITS.barcode}}$'`)}`,
    ),
    index('vinyl_details_discogs_release_id_idx').on(t.discogsReleaseId),
    index('vinyl_details_discogs_master_id_idx').on(t.discogsMasterId),
    index('vinyl_details_musicbrainz_release_id_idx').on(t.musicbrainzReleaseId),
    index('vinyl_details_musicbrainz_release_group_id_idx').on(t.musicbrainzReleaseGroupId),
  ],
);
