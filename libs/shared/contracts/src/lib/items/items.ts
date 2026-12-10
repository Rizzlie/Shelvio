import * as z from 'zod';
import { CandidateRef } from '../candidate-ref';
import { Collection } from '../collections';
import { Picture } from '../images';
import { BookDetails, BookDetailsInput } from './book';
import { Credit, CreditsInput } from './credits';
import { Genre, GenreIdsInput } from './genres';
import { IsoDate, ITEM_LIMITS, ItemType, Money, OwnershipStatus, Priority } from './item-fields';
import { optional, optionalText } from './optional';
import { Shelf, ShelfIdInput, Tag, TagIdsInput } from './organisation';
import { VinylDetails, VinylDetailsInput } from './vinyl';

/*
 * Items (ADR-0002): fields every item has, plus a nested `book` or `vinyl` object chosen by
 * `itemType`, the credits, the genres, the shelf, the tags, the cover and the photo. A new item type adds its file beside `book.ts` and a variant to `CreateItem` and `Item`.
 */

/** The item's title: trimmed, then 1–500 characters. */
export const ItemTitle = z.string().trim().min(1).max(ITEM_LIMITS.title);

/** What the person types for every item, whatever its type. */
const ItemFieldsInput = z.object({
  title: ItemTitle,
  ownershipStatus: OwnershipStatus,
  priority: optional(Priority),
  rating: optional(z.number().int().min(1).max(5)),
  consumed: z.boolean().default(false),
  purchasePrice: optional(Money),
  purchaseDate: optional(IsoDate),
  notes: optionalText(ITEM_LIMITS.notes),
  /**
   * In the printed order. Each role must be one the item type credits (`item.roleNotAllowed`),
   * and a creator may appear once (`item.creatorCreditedTwice`).
   */
  credits: CreditsInput,
  /** Genres of the item's type, any number or none (`item.genreWrongType` for another type's). */
  genreIds: GenreIdsInput,
  /** A shelf of the item's collection, or none (`organisation.otherCollection` for another's). */
  shelfId: ShelfIdInput,
  /** Tags of the item's collection, any number or none (`organisation.otherCollection`). */
  tagIds: TagIdsInput,
});

/**
 * `PUT /api/items/{id}`: every editable field, replacing what was there; a field left out
 * becomes empty. `itemType` must be the item's own (the type and the collection never change).
 * The photo changes through its own routes (`SetPhoto`).
 */
export const UpdateItem = z.discriminatedUnion('itemType', [
  ItemFieldsInput.extend({ itemType: z.literal('book'), book: BookDetailsInput }),
  ItemFieldsInput.extend({ itemType: z.literal('vinyl'), vinyl: VinylDetailsInput }),
]);
/** The body as sent: optional fields may be left out. */
export type UpdateItemRequest = z.input<typeof UpdateItem>;
/** The body as parsed: every optional field present, `null` when empty. */
export type UpdateItem = z.output<typeof UpdateItem>;

/**
 * A photo uploaded with `POST /api/images/photos` by the same person and on no other item
 * (`image.notLinkable` otherwise).
 */
const PhotoImageIdInput = optional(z.uuid());

/**
 * The candidate the item was prefilled from (Szukaj): Catalog stores the source's IDs from it,
 * never its field values, which come as the person saved them. A candidate of another item type's
 * source is `common.invalid`.
 */
const FromCandidateInput = optional(CandidateRef);

/**
 * `POST /api/collections/{id}/items`: a new item, with the fields of `UpdateItem`, the photo
 * uploaded in the form before saving and the candidate it came from. Only the type, the title and
 * the ownership status are required.
 */
export const CreateItem = z.discriminatedUnion('itemType', [
  ItemFieldsInput.extend({
    itemType: z.literal('book'),
    book: BookDetailsInput,
    photoImageId: PhotoImageIdInput,
    fromCandidate: FromCandidateInput,
  }),
  ItemFieldsInput.extend({
    itemType: z.literal('vinyl'),
    vinyl: VinylDetailsInput,
    photoImageId: PhotoImageIdInput,
    fromCandidate: FromCandidateInput,
  }),
]);
export type CreateItemRequest = z.input<typeof CreateItem>;
export type CreateItem = z.output<typeof CreateItem>;

/**
 * `PUT /api/items/{id}/photo`: the item's photo becomes this one, uploaded by the same person and
 * on no other item (`image.notLinkable`). The photo it replaces is only unlinked.
 */
export const SetPhoto = z.object({ imageId: z.uuid() });
export type SetPhoto = z.infer<typeof SetPhoto>;

/**
 * `POST /api/items/{id}/mark-owned` ("Mam to"): a wanted item becomes owned with these purchase
 * details, written as sent; a field left out becomes empty.
 */
export const MarkOwned = z.object({
  purchasePrice: optional(Money),
  purchaseDate: optional(IsoDate),
});
export type MarkOwnedRequest = z.input<typeof MarkOwned>;
export type MarkOwned = z.output<typeof MarkOwned>;

/**
 * `POST /api/items/{id}/move` ("Przenieś"): the collection the item moves to, another of those
 * where the person may edit items.
 */
export const MoveItem = z.object({ collectionId: z.uuid() });
export type MoveItem = z.infer<typeof MoveItem>;

/** The `{id}` of the `/api/items/{id}` routes. */
export const ItemParams = z.object({ id: z.uuid() });
export type ItemParams = z.infer<typeof ItemParams>;

/**
 * The item's IDs at the metadata sources it came from, one group per source, for the "Źródła"
 * line. A source the item has no ID for is absent; an item entered by hand has none.
 */
export const ExternalIds = z.object({
  bn: z.object({ recordId: z.string() }).optional(),
  openLibrary: z
    .object({ editionId: z.string().nullable(), workId: z.string().nullable() })
    .optional(),
  discogs: z
    .object({ releaseId: z.number().int().nullable(), masterId: z.number().int().nullable() })
    .optional(),
  musicBrainz: z
    .object({ releaseId: z.uuid().nullable(), releaseGroupId: z.uuid().nullable() })
    .optional(),
});
export type ExternalIds = z.infer<typeof ExternalIds>;

/**
 * Price and purchase date, present only for someone who may see them (always the Owner), and
 * then whatever the ownership status, so switching back to Mam brings kept values back.
 */
export const PurchaseDetails = z.object({
  price: Money.nullable(),
  date: IsoDate.nullable(),
});
export type PurchaseDetails = z.infer<typeof PurchaseDetails>;

/** Who added or changed the item is never part of it (ticket 21). */
const ItemFields = z.object({
  id: z.uuid(),
  title: z.string(),
  ownershipStatus: OwnershipStatus,
  priority: Priority.nullable(),
  rating: z.number().int().nullable(),
  consumed: z.boolean(),
  purchase: PurchaseDetails.optional(),
  notes: z.string().nullable(),
  /** In the printed order. */
  credits: z.array(Credit),
  /** In their list's order, retired ones included. */
  genres: z.array(Genre),
  shelf: Shelf.nullable(),
  /** In Polish alphabetical order. */
  tags: z.array(Tag),
  /** Copied from a metadata source; read-only. */
  cover: Picture.nullable(),
  /** The person's own photo of their copy. */
  photo: Picture.nullable(),
  /** The item's collection, with the actor's role in it for the role chip. */
  collection: Collection,
  externalIds: ExternalIds,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

/** `GET /api/items/{id}` and the answer to creating one. */
export const Item = z.discriminatedUnion('itemType', [
  ItemFields.extend({ itemType: z.literal('book'), book: BookDetails }),
  ItemFields.extend({ itemType: z.literal('vinyl'), vinyl: VinylDetails }),
]);
export type Item = z.infer<typeof Item>;

/** One row of the temporary collection list. */
export const ItemSummary = z.object({
  id: z.uuid(),
  itemType: ItemType,
  title: z.string(),
  /** The name of the creator credited first, if any. */
  firstCreator: z.string().nullable(),
  /** For the thumbnail: the cover, else the photo, else the placeholder. */
  cover: Picture.nullable(),
  photo: Picture.nullable(),
});
export type ItemSummary = z.infer<typeof ItemSummary>;

/** `GET /api/collections/{id}/items?cursor=`: the next page starts after `cursor`. */
export const CollectionItemsQuery = z.object({ cursor: z.uuid().optional() });
export type CollectionItemsQuery = z.infer<typeof CollectionItemsQuery>;

/**
 * A page of the temporary collection list: newest first, 50 at a time. `nextCursor` asks for
 * the next page; `null` on the last one.
 */
export const CollectionItemsPage = z.object({
  items: z.array(ItemSummary),
  nextCursor: z.uuid().nullable(),
});
export type CollectionItemsPage = z.infer<typeof CollectionItemsPage>;

/** Rows per page of the temporary collection list. */
export const COLLECTION_ITEMS_PAGE_SIZE = 50;
