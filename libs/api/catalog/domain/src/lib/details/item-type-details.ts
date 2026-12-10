import type { Database } from '@shelvio/api/db';
import type { CreateItem, Item, ItemType } from '@shelvio/shared/contracts';
import type { SourceIdColumns } from '../from-candidate';

/** What the person typed for an item type's own fields: `CreateItem`'s `book`, `vinyl`… */
export type DetailsInput<T extends ItemType> =
  Extract<CreateItem, { itemType: T }> extends infer Input
    ? T extends keyof Input
      ? Input[T]
      : never
    : never;

/** The part of an `Item` its type gives: `itemType`, the details object and the external IDs. */
export type ItemDetails<T extends ItemType> = T extends ItemType
  ? Pick<
      Extract<Item, { itemType: T }>,
      Extract<keyof Extract<Item, { itemType: T }>, 'itemType' | 'externalIds' | T>
    >
  : never;

/** A details row ready to be written once its item exists, and its searchable values. */
export interface PreparedDetails {
  readonly searchable: readonly (string | null)[];
  /**
   * Adds the row of a new item, with the external IDs of the candidate it was saved from (each
   * type keeps only its own columns).
   */
  insert(
    db: Pick<Database, 'insert'>,
    itemId: string,
    sourceIds: SourceIdColumns,
  ): Promise<unknown>;
  /** Replaces the typed fields of an existing item's row; its external IDs stay. */
  update(db: Pick<Database, 'update'>, itemId: string): Promise<unknown>;
}

/**
 * How an item type is written to and read from its details table (ADR-0002). Each type has its
 * own file beside this one; `Catalog` picks it by `itemType`.
 */
export interface ItemTypeDetails<T extends ItemType> {
  /** The details row for what the person typed. */
  prepare(input: DetailsInput<T>): PreparedDetails;
  /** The item's details, or `undefined` when its row is missing. */
  load(db: Pick<Database, 'select'>, itemId: string): Promise<ItemDetails<T> | undefined>;
}
