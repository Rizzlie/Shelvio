import { marker } from '@jsverse/transloco-keys-manager/marker';
import type {
  Binding,
  CollectionRole,
  CreditRole,
  ItemType,
  OwnershipStatus,
  Priority,
  ReleaseKind,
  VinylSize,
  VinylSpeed,
} from '@shelvio/shared/contracts';
import type { ItemFormError } from './item-form/form-rules';

/*
 * How each closed value is named in the interface: keys in the `catalog` scope, typed against the
 * shared enums so a new value doesn't compile until it has a name.
 */

export const ITEM_TYPE_KEYS = {
  book: marker('values.itemType.book', undefined, 'catalog'),
  vinyl: marker('values.itemType.vinyl', undefined, 'catalog'),
} as const satisfies Record<ItemType, string>;

/** The Material Symbols icon of each item type. */
export const ITEM_TYPE_ICONS = {
  book: 'menu_book',
  vinyl: 'album',
} as const satisfies Record<ItemType, string>;

export const OWNERSHIP_STATUS_KEYS = {
  owned: marker('values.ownershipStatus.owned', undefined, 'catalog'),
  wanted: marker('values.ownershipStatus.wanted', undefined, 'catalog'),
} as const satisfies Record<OwnershipStatus, string>;

export const OWNERSHIP_STATUS_ICONS = {
  owned: 'inventory_2',
  wanted: 'bookmark',
} as const satisfies Record<OwnershipStatus, string>;

/** The duplicate notice, by the ownership status of the item found. */
export const DUPLICATE_KEYS = {
  owned: marker('duplicate.owned', undefined, 'catalog'),
  wanted: marker('duplicate.wanted', undefined, 'catalog'),
} as const satisfies Record<OwnershipStatus, string>;

export const PRIORITY_KEYS = {
  low: marker('values.priority.low', undefined, 'catalog'),
  medium: marker('values.priority.medium', undefined, 'catalog'),
  high: marker('values.priority.high', undefined, 'catalog'),
} as const satisfies Record<Priority, string>;

export const BINDING_KEYS = {
  hardcover: marker('values.binding.hardcover', undefined, 'catalog'),
  paperback: marker('values.binding.paperback', undefined, 'catalog'),
  other: marker('values.binding.other', undefined, 'catalog'),
} as const satisfies Record<Binding, string>;

export const RELEASE_KIND_KEYS = {
  album: marker('values.releaseKind.album', undefined, 'catalog'),
  ep: marker('values.releaseKind.ep', undefined, 'catalog'),
  single: marker('values.releaseKind.single', undefined, 'catalog'),
  compilation: marker('values.releaseKind.compilation', undefined, 'catalog'),
} as const satisfies Record<ReleaseKind, string>;

/** Sizes and speeds are shown as numbers, not translated. */
/**
 * Record sizes in the order the form offers them, largest first (UI brief 3.5). Not
 * `VinylSize.options`: Zod keeps enum values as object keys, which puts integer-like ones in
 * ascending order.
 */
export const VINYL_SIZES = ['12', '10', '7'] as const satisfies readonly VinylSize[];

export const VINYL_SIZE_TEXT = {
  '12': '12″',
  '10': '10″',
  '7': '7″',
} as const satisfies Record<VinylSize, string>;

export const VINYL_SPEED_TEXT = {
  '33': '33⅓',
  '45': '45',
  '78': '78',
} as const satisfies Record<VinylSpeed, string>;

/** What a creator did on an item, as "Twórcy" names it. */
export const CREDIT_ROLE_KEYS = {
  author: marker('values.creditRole.author', undefined, 'catalog'),
  translator: marker('values.creditRole.translator', undefined, 'catalog'),
  artist: marker('values.creditRole.artist', undefined, 'catalog'),
} as const satisfies Record<CreditRole, string>;

/** The person's role in the item's collection, for the chip beside it. */
export const ROLE_KEYS = {
  owner: marker('values.role.owner', undefined, 'catalog'),
} as const satisfies Record<CollectionRole, string>;

/** "Przeczytana" for a book, "Przesłuchany" for a record. */
export const CONSUMED_KEYS = {
  book: marker('values.consumed.book', undefined, 'catalog'),
  vinyl: marker('values.consumed.vinyl', undefined, 'catalog'),
} as const satisfies Record<ItemType, string>;

export const FORM_ERROR_KEYS = {
  required: marker('form.errors.required', undefined, 'catalog'),
  tooLong: marker('form.errors.tooLong', undefined, 'catalog'),
  year: marker('form.errors.year', undefined, 'catalog'),
  wholeNumber: marker('form.errors.wholeNumber', undefined, 'catalog'),
  isbn: marker('form.errors.isbn', undefined, 'catalog'),
  barcode: marker('form.errors.barcode', undefined, 'catalog'),
  price: marker('form.errors.price', undefined, 'catalog'),
  creator: marker('form.errors.creator', undefined, 'catalog'),
  uploading: marker('form.errors.uploading', undefined, 'catalog'),
} as const satisfies Record<ItemFormError, string>;

/** The message key for a field's first error, if it has one. */
export const formErrorKey = (errors: readonly { kind: string }[]): string | undefined =>
  FORM_ERROR_KEYS[errors[0]?.kind as ItemFormError];
