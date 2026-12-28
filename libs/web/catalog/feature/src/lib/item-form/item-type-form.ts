import type { InputSignal, Type } from '@angular/core';
import type { FieldTree, SchemaPathTree } from '@angular/forms/signals';
import type { CreateItemRequest, Item, ItemType } from '@shelvio/shared/contracts';

/** The part of `CreateItem` an item type adds: its `itemType` and its details object. */
export type ItemTypeRequest<T extends ItemType> = T extends ItemType
  ? Pick<TypedRequest<T>, Extract<keyof TypedRequest<T>, 'itemType' | T>>
  : never;

type TypedRequest<T extends ItemType> = Extract<CreateItemRequest, { itemType: T }>;

/** The details object of a saved item of type `T`: `Item`'s `book`, `vinyl`… */
export type SavedDetails<T extends ItemType> =
  Extract<Item, { itemType: T }> extends infer Saved
    ? T extends keyof Saved
      ? Saved[T]
      : never
    : never;

/** A component that draws some of an item type's fields over the form's part for that type. */
export interface ItemTypeFields<M> {
  readonly form: InputSignal<FieldTree<M>>;
}

/**
 * Everything the item form needs to know about one item type, so the form itself never asks
 * which type it has. `M` is what the form edits for the type (strings for numbers, `''` for no
 * choice, like the rest of the form). Register one per type in `ITEM_TYPE_FORMS`.
 */
export interface ItemTypeForm<T extends ItemType, M> {
  /** The type's fields, empty, for a new item. */
  readonly empty: () => M;
  /** The rules for the type's fields; they apply only while the type is chosen. */
  readonly schema: (path: SchemaPathTree<M>) => void;
  /** The type's part of the request, from what the form holds. */
  readonly toRequest: (model: M) => ItemTypeRequest<T>;
  /** The ISBN-13 the fields hold, `null` without a valid one; for a type that has ISBNs. */
  readonly isbn13?: (model: M) => string | null;
  /** The type's fields holding a saved item's details, for "Edytuj pozycję". */
  readonly fromDetails: (details: SavedDetails<T>) => M;
  /** The type's fields in the "Szczegóły" section. */
  readonly details: Type<ItemTypeFields<M>>;
  /** Fields the type adds to "Podstawowe", under the title (a book's subtitle). */
  readonly basics?: Type<ItemTypeFields<M>>;
}
