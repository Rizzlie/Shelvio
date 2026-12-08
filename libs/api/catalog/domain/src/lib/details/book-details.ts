import { bookDetails } from '@shelvio/api/db';
import { ValidationFailed } from '@shelvio/api/errors';
import { type BookDetails, type ExternalIds, normaliseIsbn } from '@shelvio/shared/contracts';
import { eq } from 'drizzle-orm';
import type { ItemTypeDetails } from './item-type-details';

type BookRow = typeof bookDetails.$inferSelect;

/** The stored ISBN-13, or `item.invalidIsbn` for something that isn't an ISBN. */
function isbn13Of(typed: string | null): string | null {
  if (typed === null) return null;
  const isbn13 = normaliseIsbn(typed);
  if (!isbn13) throw new ValidationFailed('item.invalidIsbn', { field: 'isbn' });
  return isbn13;
}

const read = (row: BookRow): BookDetails => ({
  subtitle: row.subtitle,
  publisher: row.publisher,
  year: row.year,
  language: row.language,
  pageCount: row.pageCount,
  series: row.series,
  volumeNumber: row.volumeNumber,
  binding: row.binding,
  isbn13: row.isbn13,
});

const externalIdsOf = (row: BookRow): ExternalIds => ({
  ...(row.bnRecordId && { bn: { recordId: row.bnRecordId } }),
  ...((row.openlibraryEditionId || row.openlibraryWorkId) && {
    openLibrary: { editionId: row.openlibraryEditionId, workId: row.openlibraryWorkId },
  }),
});

/** A book's `book_details` row. The ISBN is stored as ISBN-13. */
export const BOOK_DETAILS: ItemTypeDetails<'book'> = {
  prepare: ({ isbn, ...fields }) => {
    const values = { ...fields, isbn13: isbn13Of(isbn) };
    return {
      searchable: [values.subtitle, values.series, values.publisher, values.isbn13],
      insert: (db, itemId, { bnRecordId, openlibraryEditionId, openlibraryWorkId }) =>
        db
          .insert(bookDetails)
          .values({ ...values, itemId, bnRecordId, openlibraryEditionId, openlibraryWorkId }),
      update: (db, itemId) =>
        db.update(bookDetails).set(values).where(eq(bookDetails.itemId, itemId)),
    };
  },
  load: async (db, itemId) => {
    const [row] = await db.select().from(bookDetails).where(eq(bookDetails.itemId, itemId));
    return row && { itemType: 'book', book: read(row), externalIds: externalIdsOf(row) };
  },
};
