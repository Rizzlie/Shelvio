import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { BookDetails, VinylDetails } from '@shelvio/shared/contracts';
import { hyphenateIsbn } from '@shelvio/web/shared/formatting/isbn';
import { codeName, COUNTRY_OPTIONS, LANGUAGE_OPTIONS } from '../code-options';
import { BINDING_KEYS } from '../labels';
import { type FormatPart, vinylFormatParts } from '../vinyl-format';

/** One row of "Szczegóły wydania": a label key and its value, in the `catalog` scope. */
export interface EditionRow {
  readonly label: string;
  readonly value: readonly FormatPart[];
}

const text = (value: string | number | null): readonly FormatPart[] =>
  value === null || value === '' ? [] : [{ text: String(value) }];

/** "Wiedźmin, t. 1", or whichever of the two is filled. */
function seriesAndVolume({ series, volumeNumber }: BookDetails): readonly FormatPart[] {
  if (series && volumeNumber) {
    return [
      {
        key: marker('item.seriesVolume', undefined, 'catalog'),
        params: { series, volume: volumeNumber },
      },
    ];
  }
  return text(series ?? volumeNumber);
}

const bookRows = (book: BookDetails): EditionRow[] => [
  { label: marker('form.book.publisher', undefined, 'catalog'), value: text(book.publisher) },
  { label: marker('form.book.year', undefined, 'catalog'), value: text(book.year) },
  {
    label: marker('form.book.language', undefined, 'catalog'),
    value: book.language ? text(codeName(LANGUAGE_OPTIONS, book.language)) : [],
  },
  { label: marker('form.book.pageCount', undefined, 'catalog'), value: text(book.pageCount) },
  { label: marker('form.book.series', undefined, 'catalog'), value: seriesAndVolume(book) },
  {
    label: marker('form.book.binding', undefined, 'catalog'),
    value: book.binding ? [{ key: BINDING_KEYS[book.binding] }] : [],
  },
  {
    label: marker('form.book.isbn', undefined, 'catalog'),
    value: book.isbn13 ? text(hyphenateIsbn(book.isbn13)) : [],
  },
];

const vinylRows = (vinyl: VinylDetails): EditionRow[] => [
  { label: marker('form.vinyl.label', undefined, 'catalog'), value: text(vinyl.label) },
  {
    label: marker('form.vinyl.catalogueNumber', undefined, 'catalog'),
    value: text(vinyl.catalogueNumber),
  },
  {
    label: marker('form.vinyl.country', undefined, 'catalog'),
    value: vinyl.country ? text(codeName(COUNTRY_OPTIONS, vinyl.country)) : [],
  },
  { label: marker('form.vinyl.year', undefined, 'catalog'), value: text(vinyl.year) },
  {
    label: marker('form.vinyl.originalYear', undefined, 'catalog'),
    value: text(vinyl.originalYear),
  },
  { label: marker('item.format', undefined, 'catalog'), value: vinylFormatParts(vinyl) },
  { label: marker('form.vinyl.barcode', undefined, 'catalog'), value: text(vinyl.barcode) },
];

/** What has edition details: an item, or a candidate shaped like one. */
export type WithDetails =
  | { readonly itemType: 'book'; readonly book: BookDetails }
  | { readonly itemType: 'vinyl'; readonly vinyl: VinylDetails };

/**
 * "Szczegóły wydania" of an item page (UI brief 3.3), and the key fields of Szukaj's preview: only
 * the filled fields, the ISBN-13 hyphenated, language and country by their Polish names, a
 * record's format in one line.
 */
export function editionRows(item: WithDetails): readonly EditionRow[] {
  const rows = item.itemType === 'book' ? bookRows(item.book) : vinylRows(item.vinyl);
  return rows.filter((row) => row.value.length > 0);
}
