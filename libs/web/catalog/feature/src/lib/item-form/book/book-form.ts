import type { SchemaPathTree } from '@angular/forms/signals';
import { type Binding, ITEM_LIMITS, normaliseIsbn } from '@shelvio/shared/contracts';
import { longerThan, refuseUnless, wholeNumber, year } from '../form-rules';
import { choice, fromChoice, fromInteger, fromText, integer, text } from '../form-values';
import type { ItemTypeForm } from '../item-type-form';
import { BookBasicsFields } from './book-basics-fields';
import { BookDetailsFields } from './book-details-fields';

/** What the item form edits for a book. */
export interface BookFormModel {
  subtitle: string;
  publisher: string;
  year: string;
  language: string;
  pageCount: string;
  series: string;
  volumeNumber: string;
  binding: Binding | '';
  isbn: string;
}

function bookSchema(book: SchemaPathTree<BookFormModel>): void {
  for (const field of [book.subtitle, book.publisher, book.series]) {
    longerThan(field, ITEM_LIMITS.text);
  }
  longerThan(book.volumeNumber, ITEM_LIMITS.volumeNumber);
  year(book.year);
  wholeNumber(book.pageCount, ITEM_LIMITS.maxPageCount);
  refuseUnless(book.isbn, 'isbn', (typed) => normaliseIsbn(typed) !== null);
}

/** A book in the item form: the subtitle under the title, the edition fields in "Szczegóły". */
export const BOOK_FORM: ItemTypeForm<'book', BookFormModel> = {
  empty: () => ({
    subtitle: '',
    publisher: '',
    year: '',
    language: '',
    pageCount: '',
    series: '',
    volumeNumber: '',
    binding: '',
    isbn: '',
  }),
  schema: bookSchema,
  toRequest: (book) => ({
    itemType: 'book',
    book: {
      subtitle: text(book.subtitle),
      publisher: text(book.publisher),
      year: integer(book.year),
      language: text(book.language),
      pageCount: integer(book.pageCount),
      series: text(book.series),
      volumeNumber: text(book.volumeNumber),
      binding: choice(book.binding),
      isbn: text(book.isbn),
    },
  }),
  isbn13: (book) => normaliseIsbn(book.isbn),
  fromDetails: (book) => ({
    subtitle: fromText(book.subtitle),
    publisher: fromText(book.publisher),
    year: fromInteger(book.year),
    language: fromText(book.language),
    pageCount: fromInteger(book.pageCount),
    series: fromText(book.series),
    volumeNumber: fromText(book.volumeNumber),
    binding: fromChoice(book.binding),
    // The ISBN is saved as ISBN-13, whatever was typed.
    isbn: fromText(book.isbn13),
  }),
  details: BookDetailsFields,
  basics: BookBasicsFields,
};
