import { type SchemaPath, validate } from '@angular/forms/signals';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { CollectionName } from '@shelvio/shared/contracts';

/** What can be wrong with a typed name, by the contract's Zod issue code. */
const NAME_ERRORS = {
  too_small: 'required',
  too_big: 'tooLong',
} as const satisfies Record<string, string>;

type NameError = (typeof NAME_ERRORS)[keyof typeof NAME_ERRORS];

/** The message for each name error, in the `collections` scope. */
export const NAME_ERROR_KEYS = {
  required: marker('name.required', undefined, 'collections'),
  tooLong: marker('name.tooLong', undefined, 'collections'),
} as const satisfies Record<NameError, string>;

/**
 * A collection name field follows the API's contract (`CollectionName`: trimmed, 1–80
 * characters), so the form refuses exactly what the API would.
 */
export function validCollectionName(name: SchemaPath<string>): void {
  validate(name, ({ value }) => {
    const [issue] = CollectionName.safeParse(value()).error?.issues ?? [];
    return issue && { kind: NAME_ERRORS[issue.code as keyof typeof NAME_ERRORS] ?? 'required' };
  });
}

/** The full translation key for a name field's first error, if it has one. */
export const nameErrorKey = (errors: readonly { kind: string }[]): string | undefined => {
  const key = NAME_ERROR_KEYS[errors[0]?.kind as NameError];
  return key && `collections.${key}`;
};
