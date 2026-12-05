import { Binding, ITEM_LIMITS } from '@shelvio/shared/contracts';
import { sql } from 'drizzle-orm';
import { char, check, index, integer, pgTable, smallint, text } from 'drizzle-orm/pg-core';
import { enumCheck, textEnum } from '../../columns';
import { trimmedText, yearRange } from './columns';
import { detailsKey, detailsOf } from './details-key';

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
