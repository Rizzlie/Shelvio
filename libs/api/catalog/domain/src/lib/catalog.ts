import type { Collections } from '@shelvio/api/collections/domain';
import { bookDetails, type Database, items, vinylDetails } from '@shelvio/api/db';
import { NotFound, ValidationFailed } from '@shelvio/api/errors';
import type { Actor } from '@shelvio/api/identity/domain';
import {
  type BookDetails,
  type Collection,
  COLLECTION_ITEMS_PAGE_SIZE,
  type CollectionItemsPage,
  type CreateItem,
  type ExternalIds,
  type Item,
  normaliseIsbn,
  type VinylDetails,
} from '@shelvio/shared/contracts';
import { and, desc, eq, isNull, lt } from 'drizzle-orm';
import { validate as isUuid } from 'uuid';
import { searchText } from './search-text';

export interface CatalogDependencies {
  db: Database;
  /** Asked before every operation whether the actor may do it in the collection. */
  collections: Collections;
}

type ItemRow = typeof items.$inferSelect;
type BookRow = typeof bookDetails.$inferSelect;
type VinylRow = typeof vinylDetails.$inferSelect;
type BookInput = Extract<CreateItem, { itemType: 'book' }>['book'];
type VinylInput = Extract<CreateItem, { itemType: 'vinyl' }>['vinyl'];

/** A details row ready to be written once its item exists, and its searchable values. */
interface PreparedDetails {
  readonly searchable: readonly (string | null)[];
  insert(db: Pick<Database, 'insert'>, itemId: string): Promise<unknown>;
}

/** An unknown, deleted or inaccessible item: the caller can't tell which. */
const notFound = () => new NotFound('common.notFound');

/** The stored ISBN-13, or `item.invalidIsbn` for something that isn't an ISBN. */
function isbn13Of(typed: string | null): string | null {
  if (typed === null) return null;
  const isbn13 = normaliseIsbn(typed);
  if (!isbn13) throw new ValidationFailed('item.invalidIsbn', { field: 'isbn' });
  return isbn13;
}

/** How each item type is written to and read from its details table (ADR-0002). */
const DETAILS = {
  book: {
    prepare: ({ isbn, ...fields }: BookInput): PreparedDetails => {
      const values = { ...fields, isbn13: isbn13Of(isbn) };
      return {
        searchable: [values.subtitle, values.series, values.publisher, values.isbn13],
        insert: (db, itemId) => db.insert(bookDetails).values({ ...values, itemId }),
      };
    },
    read: (row: BookRow): BookDetails => ({
      subtitle: row.subtitle,
      publisher: row.publisher,
      year: row.year,
      language: row.language,
      pageCount: row.pageCount,
      series: row.series,
      volumeNumber: row.volumeNumber,
      binding: row.binding,
      isbn13: row.isbn13,
    }),
    externalIds: (row: BookRow): ExternalIds => ({
      ...(row.bnRecordId && { bn: { recordId: row.bnRecordId } }),
      ...((row.openlibraryEditionId || row.openlibraryWorkId) && {
        openLibrary: { editionId: row.openlibraryEditionId, workId: row.openlibraryWorkId },
      }),
    }),
  },
  vinyl: {
    prepare: (values: VinylInput): PreparedDetails => ({
      searchable: [values.label, values.catalogueNumber, values.barcode],
      insert: (db, itemId) => db.insert(vinylDetails).values({ ...values, itemId }),
    }),
    read: (row: VinylRow): VinylDetails => ({
      label: row.label,
      catalogueNumber: row.catalogueNumber,
      country: row.country,
      year: row.year,
      originalYear: row.originalYear,
      discCount: row.discCount,
      size: row.size,
      speed: row.speed,
      releaseKind: row.releaseKind,
      reissue: row.reissue,
      formatNotes: row.formatNotes,
      barcode: row.barcode,
    }),
    externalIds: (row: VinylRow): ExternalIds => ({
      ...((row.discogsReleaseId || row.discogsMasterId) && {
        discogs: { releaseId: row.discogsReleaseId, masterId: row.discogsMasterId },
      }),
      ...((row.musicbrainzReleaseId || row.musicbrainzReleaseGroupId) && {
        musicBrainz: {
          releaseId: row.musicbrainzReleaseId,
          releaseGroupId: row.musicbrainzReleaseGroupId,
        },
      }),
    }),
  },
} as const;

/** The columns of `items` a create or an edit writes, from the parsed input. */
const itemColumns = (input: CreateItem) => ({
  title: input.title,
  ownershipStatus: input.ownershipStatus,
  priority: input.priority,
  rating: input.rating,
  consumed: input.consumed,
  purchasePriceMinor: input.purchasePrice?.amountMinor ?? null,
  purchaseCurrency: input.purchasePrice?.currency ?? null,
  purchaseDate: input.purchaseDate,
  notes: input.notes,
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
    const details =
      input.itemType === 'book'
        ? DETAILS.book.prepare(input.book)
        : DETAILS.vinyl.prepare(input.vinyl);

    const id = await this.deps.db.transaction(async (tx) => {
      const [item] = await tx
        .insert(items)
        .values({
          ...itemColumns(input),
          collectionId,
          itemType: input.itemType,
          searchText: searchText([input.title, ...details.searchable]),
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
    // An id that isn't a UUID names nothing; Postgres would refuse to compare it.
    if (!isUuid(id)) throw notFound();
    const [found] = await this.deps.db
      .select({ item: items, book: bookDetails, vinyl: vinylDetails })
      .from(items)
      .leftJoin(bookDetails, eq(bookDetails.itemId, items.id))
      .leftJoin(vinylDetails, eq(vinylDetails.itemId, items.id))
      .where(and(eq(items.id, id), isNull(items.deletedAt)));
    if (!found) throw notFound();

    const { collections } = this.deps;
    const collection = await collections.getCollection(actor, found.item.collectionId);
    const seesPurchaseDetails = await collections.canSeePurchaseDetails(actor, collection.id);
    const common = commonFields(found.item, collection, seesPurchaseDetails);

    if (found.item.itemType === 'book' && found.book) {
      const { read, externalIds } = DETAILS.book;
      const book = found.book;
      return { ...common, itemType: 'book', book: read(book), externalIds: externalIds(book) };
    }
    if (found.item.itemType === 'vinyl' && found.vinyl) {
      const { read, externalIds } = DETAILS.vinyl;
      const vinyl = found.vinyl;
      return { ...common, itemType: 'vinyl', vinyl: read(vinyl), externalIds: externalIds(vinyl) };
    }
    throw new Error(`Item ${id} has no details row for its type ${found.item.itemType}`);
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
          isNull(items.deletedAt),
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
}
