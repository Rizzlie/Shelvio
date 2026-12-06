import type { ItemType, OwnershipStatus } from '@shelvio/shared/contracts';

/** The "Dodaj pozycję" page. */
export const ADD_ITEM_PATH = '/add';

/**
 * Where "Dodaj" was pressed, carried to "Dodaj pozycję" as query parameters so its choices start
 * from there: the collection, and later the item type, ownership status and shelf of a filtered
 * view (`mvp-browse`). Every value is optional.
 */
export interface AddItemContext {
  readonly collection?: string;
  readonly itemType?: ItemType;
  readonly ownershipStatus?: OwnershipStatus;
  /** A shelf of `collection`. */
  readonly shelf?: string;
}

/** Router commands for an item's own page. */
export const itemLink = (id: string) => ['/items', id] as const;

/** Router commands for "Edytuj pozycję" of an item. */
export const editItemLink = (id: string) => [...itemLink(id), 'edit'] as const;
