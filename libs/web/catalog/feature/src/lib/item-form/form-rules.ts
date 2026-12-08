import { type SchemaPath, validate } from '@angular/forms/signals';
import { ITEM_LIMITS } from '@shelvio/shared/contracts';

/** The kinds of error the form shows, each with its message in the `catalog` scope. */
export type ItemFormError =
  | 'required'
  | 'tooLong'
  | 'year'
  | 'wholeNumber'
  | 'isbn'
  | 'barcode'
  | 'price'
  | 'creator'
  | 'uploading';

/** Refuses the field's value with `kind` when `valid` says no; empty values always pass. */
export const refuseUnless = (
  path: SchemaPath<string>,
  kind: ItemFormError,
  valid: (value: string) => boolean,
) =>
  validate(path, ({ value }) => {
    const typed = value().trim();
    return typed && !valid(typed) ? { kind } : undefined;
  });

/** Refuses text longer than `max` characters once trimmed. */
export const longerThan = (path: SchemaPath<string>, max: number) =>
  validate(path, ({ value }) => (value().trim().length > max ? { kind: 'tooLong' } : undefined));

/** Refuses anything but a whole number from 1 to `max`. */
export const wholeNumber = (path: SchemaPath<string>, max: number) =>
  refuseUnless(path, 'wholeNumber', (typed) => /^\d+$/.test(typed) && +typed >= 1 && +typed <= max);

/** Refuses anything but a four-digit year the API accepts. */
export const year = (path: SchemaPath<string>) =>
  refuseUnless(
    path,
    'year',
    (typed) =>
      /^\d{4}$/.test(typed) && +typed >= ITEM_LIMITS.minYear && +typed <= ITEM_LIMITS.maxYear,
  );
