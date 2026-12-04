import { type SchemaPath, type SchemaPathTree, applyWhen, validate } from '@angular/forms/signals';
import {
  type Binding,
  type CreateItemRequest,
  ITEM_LIMITS,
  type ItemType,
  normaliseIsbn,
  type OwnershipStatus,
  type Priority,
  type ReleaseKind,
  type VinylSize,
  type VinylSpeed,
} from '@shelvio/shared/contracts';
import { parseAmount, toIsoDate } from '@shelvio/web/shared/formatting';

/**
 * What the item form edits. Text inputs hold strings (numbers too, so an empty field is `''`
 * rather than `0`), selects hold `''` for "none", and the rating holds `0` for no stars.
 * `toCreateItem` turns it into the API's `CreateItem`.
 */
export interface ItemFormModel {
  itemType: ItemType;
  title: string;
  ownershipStatus: OwnershipStatus;
  priority: Priority | '';
  rating: number;
  consumed: boolean;
  price: string;
  purchaseDate: Date | null;
  notes: string;
  book: {
    subtitle: string;
    publisher: string;
    year: string;
    language: string;
    pageCount: string;
    series: string;
    volumeNumber: string;
    binding: Binding | '';
    isbn: string;
  };
  vinyl: {
    label: string;
    catalogueNumber: string;
    country: string;
    year: string;
    originalYear: string;
    discCount: string;
    size: VinylSize | '';
    speed: VinylSpeed | '';
    releaseKind: ReleaseKind | '';
    reissue: boolean;
    formatNotes: string;
    barcode: string;
  };
}

/** An empty form for a new item of `itemType`, Mam unless the context says Chcę mieć. */
export const emptyItemForm = (
  itemType: ItemType,
  ownershipStatus: OwnershipStatus,
): ItemFormModel => ({
  itemType,
  title: '',
  ownershipStatus,
  priority: '',
  rating: 0,
  consumed: false,
  price: '',
  purchaseDate: null,
  notes: '',
  book: {
    subtitle: '',
    publisher: '',
    year: '',
    language: '',
    pageCount: '',
    series: '',
    volumeNumber: '',
    binding: '',
    isbn: '',
  },
  vinyl: {
    label: '',
    catalogueNumber: '',
    country: '',
    year: '',
    originalYear: '',
    discCount: '',
    size: '',
    speed: '',
    releaseKind: '',
    reissue: false,
    formatNotes: '',
    barcode: '',
  },
});

/** The kinds of error the form shows, each with its message in the `catalog` scope. */
export type ItemFormError =
  'required' | 'tooLong' | 'year' | 'wholeNumber' | 'isbn' | 'barcode' | 'price';

/** Refuses the field's value with `kind` when `invalid` says so; empty values always pass. */
const refuseUnless = (
  path: SchemaPath<string>,
  kind: ItemFormError,
  valid: (value: string) => boolean,
) =>
  validate(path, ({ value }) => {
    const typed = value().trim();
    return typed && !valid(typed) ? { kind } : undefined;
  });

const longerThan = (path: SchemaPath<string>, max: number) =>
  validate(path, ({ value }) => (value().trim().length > max ? { kind: 'tooLong' } : undefined));

const wholeNumber = (path: SchemaPath<string>, max: number) =>
  refuseUnless(path, 'wholeNumber', (typed) => /^\d+$/.test(typed) && +typed >= 1 && +typed <= max);

const year = (path: SchemaPath<string>) =>
  refuseUnless(
    path,
    'year',
    (typed) =>
      /^\d{4}$/.test(typed) && +typed >= ITEM_LIMITS.minYear && +typed <= ITEM_LIMITS.maxYear,
  );

/**
 * The form's rules: what the API's contract refuses, checked as the person types, so they see
 * it next to the field. Only the shown type's details and, for owned items, the price count.
 */
export function itemFormSchema(path: SchemaPathTree<ItemFormModel>): void {
  validate(path.title, ({ value }) => (value().trim() ? undefined : { kind: 'required' }));
  longerThan(path.title, ITEM_LIMITS.title);
  longerThan(path.notes, ITEM_LIMITS.notes);
  applyWhen(
    path,
    ({ valueOf }) => valueOf(path.ownershipStatus) === 'owned',
    (owned) => refuseUnless(owned.price, 'price', (typed) => parseAmount(typed) !== null),
  );
  applyWhen(
    path,
    ({ valueOf }) => valueOf(path.itemType) === 'book',
    ({ book }) => {
      for (const field of [book.subtitle, book.publisher, book.series]) {
        longerThan(field, ITEM_LIMITS.text);
      }
      longerThan(book.volumeNumber, ITEM_LIMITS.volumeNumber);
      year(book.year);
      wholeNumber(book.pageCount, ITEM_LIMITS.maxPageCount);
      refuseUnless(book.isbn, 'isbn', (typed) => normaliseIsbn(typed) !== null);
    },
  );
  applyWhen(
    path,
    ({ valueOf }) => valueOf(path.itemType) === 'vinyl',
    ({ vinyl }) => {
      for (const field of [vinyl.label, vinyl.formatNotes]) longerThan(field, ITEM_LIMITS.text);
      longerThan(vinyl.catalogueNumber, ITEM_LIMITS.catalogueNumber);
      year(vinyl.year);
      year(vinyl.originalYear);
      wholeNumber(vinyl.discCount, ITEM_LIMITS.maxDiscCount);
      refuseUnless(vinyl.barcode, 'barcode', (typed) =>
        new RegExp(`^\\d{1,${ITEM_LIMITS.barcode}}$`).test(typed.replace(/\s/g, '')),
      );
    },
  );
}

const text = (value: string) => value.trim() || null;
const integer = (value: string) => (value.trim() ? Number(value.trim()) : null);
const choice = <T extends string>(value: T | '') => value || null;

/**
 * The API's `CreateItem` for what the form holds: empty fields become `null`, numbers are parsed,
 * the price becomes grosze and the date `yyyy-MM-dd`. Only the chosen type's details go. Price
 * and date go whatever the ownership status: a wanted item keeps them, hidden.
 */
export function toCreateItem(model: ItemFormModel): CreateItemRequest {
  const amountMinor = parseAmount(model.price);
  const common = {
    title: model.title.trim(),
    ownershipStatus: model.ownershipStatus,
    priority: choice(model.priority),
    rating: model.rating || null,
    consumed: model.consumed,
    purchasePrice: amountMinor === null ? null : { amountMinor, currency: 'PLN' as const },
    purchaseDate: model.purchaseDate ? toIsoDate(model.purchaseDate) : null,
    notes: text(model.notes),
  };
  if (model.itemType === 'book') {
    const { book } = model;
    return {
      ...common,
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
    };
  }
  const { vinyl } = model;
  return {
    ...common,
    itemType: 'vinyl',
    vinyl: {
      label: text(vinyl.label),
      catalogueNumber: text(vinyl.catalogueNumber),
      country: text(vinyl.country),
      year: integer(vinyl.year),
      originalYear: integer(vinyl.originalYear),
      discCount: integer(vinyl.discCount),
      size: choice(vinyl.size),
      speed: choice(vinyl.speed),
      releaseKind: choice(vinyl.releaseKind),
      reissue: vinyl.reissue,
      formatNotes: text(vinyl.formatNotes),
      barcode: text(vinyl.barcode.replace(/\s/g, '')),
    },
  };
}
