import type { Clock } from '@shelvio/api/clock';
import type { Collections } from '@shelvio/api/collections/domain';
import { type Database, items } from '@shelvio/api/db';
import { NotFound, ValidationFailed } from '@shelvio/api/errors';
import type { Actor } from '@shelvio/api/identity/domain';
import {
  type Collection,
  COLLECTION_ITEMS_PAGE_SIZE,
  type CollectionItemsPage,
  type CreateItem,
  type Item,
  type ItemType,
  type UpdateItem,
} from '@shelvio/shared/contracts';
import { and, desc, eq, isNull, lt } from 'drizzle-orm';
import { validate as isUuid } from 'uuid';
import { BOOK_DETAILS } from './details/book-details';
import type { ItemDetails, PreparedDetails } from './details/item-type-details';
import { VINYL_DETAILS } from './details/vinyl-details';
import { searchText } from './search-text';

export interface CatalogDependencies {
  db: Database;
  /** Asked before every operation whether the actor may do it in the collection. */
  collections: Collections;
  /** When an item was deleted. */
  clock: Clock;
}

type ItemRow = typeof items.$inferSelect;

/** An unknown, deleted or inaccessible item: the caller can't tell which. */
const notFound = () => new NotFound('common.notFound');

/** Items that are not deleted. */
const live = isNull(items.deletedAt);

/** The details row of the input's type, ready to write. */
function prepareDetails(input: CreateItem): PreparedDetails {
  switch (input.itemType) {
    case 'book':
      return BOOK_DETAILS.prepare(input.book);
    case 'vinyl':
      return VINYL_DETAILS.prepare(input.vinyl);
  }
}

/** The item's details, from its type's table. */
function loadDetails(
  db: Pick<Database, 'select'>,
  item: ItemRow,
): Promise<ItemDetails<ItemType> | undefined> {
  switch (item.itemType) {
    case 'book':
      return BOOK_DETAILS.load(db, item.id);
    case 'vinyl':
      return VINYL_DETAILS.load(db, item.id);
  }
}

/** The columns of `items` a create or an edit writes, from the parsed input and its details. */
const itemColumns = (input: CreateItem, details: PreparedDetails) => ({
  title: input.title,
  ownershipStatus: input.ownershipStatus,
  priority: input.priority,
  rating: input.rating,
  consumed: input.consumed,
  purchasePriceMinor: input.purchasePrice?.amountMinor ?? null,
  purchaseCurrency: input.purchasePrice?.currency ?? null,
  purchaseDate: input.purchaseDate,
  notes: input.notes,
  searchText: searchText([input.title, ...details.searchable]),
});

/** What everyone with access reads of an item, whatever its type. */
function commonFields(row: ItemRow, collection: Collection, seesPurchaseDetails: boolean) {
  return {
    id: row.id,
    title: row.title,
    ownershipStatus: row.ownershipStatus,
    priority: row.priority,
    rating: row.rating,
    consumed: row.consumed,
    ...(seesPurchaseDetails && {
      purchase: {
        price:
          row.purchasePriceMinor === null || row.purchaseCurrency === null
            ? null
            : { amountMinor: row.purchasePriceMinor, currency: row.purchaseCurrency },
        date: row.purchaseDate,
      },
    }),
    notes: row.notes,
    collection,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * The Catalog module's domain operations on items (ADR-0001), HTTP-agnostic; the REST adapter
 * lives in `@shelvio/api/catalog/feature`. Every operation first asks Collections & Access whether
 * the actor may act in the item's collection, so an item in someone else's or a deleted
 * collection is `NotFound` like an unknown one.
 */
export class Catalog {
  constructor(private readonly deps: CatalogDependencies) {}

  /**
   * Adds an item to a collection (`item:edit`): the `items` row and its details row in one
   * transaction. The ISBN is stored as ISBN-13 (`item.invalidIsbn` when it isn't an ISBN).
   */
  async createItem(actor: Actor, collectionId: string, input: CreateItem): Promise<Item> {
    await this.deps.collections.assertCan(actor, collectionId, 'item:edit');
    const details = prepareDetails(input);

    const id = await this.deps.db.transaction(async (tx) => {
      const [item] = await tx
        .insert(items)
        .values({
          ...itemColumns(input, details),
          collectionId,
          itemType: input.itemType,
          createdByUserId: actor.userId,
          updatedByUserId: actor.userId,
        })
        .returning({ id: items.id });
      await details.insert(tx, item.id);
      return item.id;
    });
    return this.getItem(actor, id);
  }

  /**
   * One item the actor may see (`collection:view`), with its purchase details only if the actor
   * may see them in its collection.
   */
  async getItem(actor: Actor, id: string): Promise<Item> {
    const item = await this.liveItem(id);
    const { collections } = this.deps;
    const collection = await collections.getCollection(actor, item.collectionId);
    const seesPurchaseDetails = await collections.canSeePurchaseDetails(actor, collection.id);
    const details = await loadDetails(this.deps.db, item);
    if (!details) throw new Error(`Item ${id} has no details row for its type ${item.itemType}`);
    return { ...commonFields(item, collection, seesPurchaseDetails), ...details };
  }

  /**
   * Replaces every editable field of an item (`item:edit`), its details row included, in one
   * transaction. The item type and collection stay: `input.itemType` must be the item's own
   * (`common.invalid` for `itemType` otherwise). External IDs stay; `updated_at`,
   * `updated_by_user_id` and `search_text` follow the change.
   */
  async updateItem(actor: Actor, id: string, input: UpdateItem): Promise<Item> {
    const item = await this.liveItem(id);
    await this.deps.collections.assertCan(actor, item.collectionId, 'item:edit');
    if (input.itemType !== item.itemType) {
      throw new ValidationFailed('common.invalid', { field: 'itemType' });
    }
    const details = prepareDetails(input);

    await this.deps.db.transaction(async (tx) => {
      await tx
        .update(items)
        .set({ ...itemColumns(input, details), updatedByUserId: actor.userId })
        .where(eq(items.id, id));
      await details.update(tx, id);
    });
    return this.getItem(actor, id);
  }

  /**
   * Deletes an item (`item:edit`) by marking it (ADR-0003): from then on it is `NotFound` and
   * left out of every list. Its details row stays with it.
   */
  async deleteItem(actor: Actor, id: string): Promise<void> {
    const item = await this.liveItem(id);
    await this.deps.collections.assertCan(actor, item.collectionId, 'item:edit');
    await this.deps.db
      .update(items)
      .set({ deletedAt: this.deps.clock.now(), deletedByUserId: actor.userId })
      .where(eq(items.id, id));
  }

  /**
   * The temporary collection list (`collection:view`) until `mvp-browse` replaces it: the
   * collection's items, newest first, 50 per page; `cursor` is the previous page's `nextCursor`.
   */
  async listCollectionItems(
    actor: Actor,
    collectionId: string,
    { cursor }: { cursor?: string } = {},
  ): Promise<CollectionItemsPage> {
    await this.deps.collections.assertCan(actor, collectionId, 'collection:view');
    if (cursor !== undefined && !isUuid(cursor)) {
      throw new ValidationFailed('common.invalid', { field: 'cursor' });
    }
    // UUIDv7 ids are time-ordered, so the newest item has the greatest id.
    const rows = await this.deps.db
      .select({ id: items.id, itemType: items.itemType, title: items.title })
      .from(items)
      .where(
        and(
          eq(items.collectionId, collectionId),
          live,
          cursor === undefined ? undefined : lt(items.id, cursor),
        ),
      )
      .orderBy(desc(items.id))
      .limit(COLLECTION_ITEMS_PAGE_SIZE + 1);
    const page = rows.slice(0, COLLECTION_ITEMS_PAGE_SIZE);
    return {
      items: page,
      nextCursor: rows.length > COLLECTION_ITEMS_PAGE_SIZE ? page[page.length - 1].id : null,
    };
  }

  /**
   * The item's row, unless it is deleted. Access to its collection is the caller's to check.
   */
  private async liveItem(id: string): Promise<ItemRow> {
    // An id that isn't a UUID names nothing; Postgres would refuse to compare it.
    if (!isUuid(id)) throw notFound();
    const [item] = await this.deps.db
      .select()
      .from(items)
      .where(and(eq(items.id, id), live));
    if (!item) throw notFound();
    return item;
  }
}
