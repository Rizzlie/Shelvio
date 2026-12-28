import type { Candidate, Item, ItemType } from '@shelvio/shared/contracts';
import { BOOK_FORM, type BookFormModel } from './book/book-form';
import type { ItemTypeForm, ItemTypeRequest } from './item-type-form';
import { VINYL_FORM, type VinylFormModel } from './vinyl/vinyl-form';

/** What the item form edits for each item type. */
export interface ItemTypeModels {
  book: BookFormModel;
  vinyl: VinylFormModel;
}

/**
 * The item form's knowledge of each item type. A new type in the contracts' `ItemType` fails to
 * compile until it has an entry here and in `ItemTypeModels`: a folder like `book/` with its
 * `ItemTypeForm` and fields components.
 */
export const ITEM_TYPE_FORMS: { readonly [T in ItemType]: ItemTypeForm<T, ItemTypeModels[T]> } = {
  book: BOOK_FORM,
  vinyl: VINYL_FORM,
};

/** The fields of every type, empty: switching type keeps what was typed for each one. */
export const emptyTypeModels = (): ItemTypeModels => ({
  book: ITEM_TYPE_FORMS.book.empty(),
  vinyl: ITEM_TYPE_FORMS.vinyl.empty(),
});

/**
 * The fields of every type, with the item's (or the candidate's) own type holding its details: the
 * other types stay empty, as the type can't change.
 */
export function typeModelsOf(item: Item | Candidate): ItemTypeModels {
  const type = item.itemType;
  // `Item` keeps its details under its type's name, as the form does, but TypeScript can't pair
  // `item[type]` with `ITEM_TYPE_FORMS[type]` across the union.
  const details = (item as unknown as Record<ItemType, never>)[type];
  return { ...emptyTypeModels(), [type]: ITEM_TYPE_FORMS[type].fromDetails(details) };
}

/** The ISBN-13 `type`'s fields hold, `null` without a valid one or when the type has none. */
export const typeIsbn13 = <T extends ItemType>(type: T, model: ItemTypeModels[T]): string | null =>
  ITEM_TYPE_FORMS[type].isbn13?.(model) ?? null;

/** The request part for `type` from the form's fields for it. */
export const typeRequest = <T extends ItemType>(
  type: T,
  model: ItemTypeModels[T],
): ItemTypeRequest<T> => ITEM_TYPE_FORMS[type].toRequest(model);
