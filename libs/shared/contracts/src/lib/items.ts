import * as z from 'zod';
import { Collection } from './collections';

/*
 * Items (ADR-0002): fields every item has, plus a nested `book` or `vinyl` object chosen by
 * `itemType`. The enum consts below also name the values the database's CHECK constraints allow.
 * Credits, genres, shelf, tags, cover and photo join the contracts with their own tickets.
 */

export const ItemType = z.enum(['book', 'vinyl']);
export type ItemType = z.infer<typeof ItemType>;

/** Exactly two statuses: Mam and Chcę mieć. */
export const OwnershipStatus = z.enum(['owned', 'wanted']);
export type OwnershipStatus = z.infer<typeof OwnershipStatus>;

/** How much a wanted item is wanted. */
export const Priority = z.enum(['low', 'medium', 'high']);
export type Priority = z.infer<typeof Priority>;

export const Binding = z.enum(['hardcover', 'paperback', 'other']);
export type Binding = z.infer<typeof Binding>;

/** Disc diameter in inches. */
export const VinylSize = z.enum(['12', '10', '7']);
export type VinylSize = z.infer<typeof VinylSize>;

/** Revolutions per minute; `33` is 33⅓. */
export const VinylSpeed = z.enum(['33', '45', '78']);
export type VinylSpeed = z.infer<typeof VinylSpeed>;

export const ReleaseKind = z.enum(['album', 'ep', 'single', 'compilation']);
export type ReleaseKind = z.infer<typeof ReleaseKind>;

/** The MVP knows złoty only; the currency still travels with every amount. */
export const Currency = z.enum(['PLN']);
export type Currency = z.infer<typeof Currency>;

/** An amount in minor units (grosze). */
export const Money = z.object({ amountMinor: z.number().int().min(0), currency: Currency });
export type Money = z.infer<typeof Money>;

/** A calendar day, `yyyy-MM-dd`, with no time or timezone. */
export const IsoDate = z.iso.date();

/** Limits shared by the contracts, the form and the database's CHECKs. */
export const ITEM_LIMITS = {
  title: 500,
  notes: 5000,
  /** Subtitle, publisher, series, label, format notes. */
  text: 500,
  catalogueNumber: 100,
  volumeNumber: 20,
  barcode: 14,
  minYear: 1000,
  maxYear: 9999,
  maxPageCount: 100_000,
  maxDiscCount: 99,
} as const;

/** Optional text: trimmed; empty or absent is `null`. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);

/** An optional value of `schema`; absent is `null`. */
const optional = <T extends z.ZodType>(schema: T) =>
  schema.nullish().transform((value) => value ?? null);

const year = z.number().int().min(ITEM_LIMITS.minYear).max(ITEM_LIMITS.maxYear);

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
});

export const BookDetailsInput = z.object({
  subtitle: optionalText(ITEM_LIMITS.text),
  publisher: optionalText(ITEM_LIMITS.text),
  year: optional(year),
  /** ISO 639-1, such as `pl`. */
  language: optional(z.string().regex(/^[a-z]{2}$/)),
  pageCount: optional(z.number().int().min(1).max(ITEM_LIMITS.maxPageCount)),
  series: optionalText(ITEM_LIMITS.text),
  /** Shown as typed: "1", "IV", "3a". */
  volumeNumber: optionalText(ITEM_LIMITS.volumeNumber),
  binding: optional(Binding),
  /**
   * ISBN-10 or ISBN-13, hyphens and spaces allowed. Stored as ISBN-13; one that isn't a valid
   * ISBN is refused with `item.invalidIsbn`.
   */
  isbn: optionalText(20),
});
export type BookDetailsInput = z.input<typeof BookDetailsInput>;

export const VinylDetailsInput = z.object({
  label: optionalText(ITEM_LIMITS.text),
  catalogueNumber: optionalText(ITEM_LIMITS.catalogueNumber),
  /** ISO 3166-1 alpha-2, such as `PL`. */
  country: optional(z.string().regex(/^[A-Z]{2}$/)),
  /** This pressing's year. */
  year: optional(year),
  /** The year of the first release. */
  originalYear: optional(year),
  discCount: optional(z.number().int().min(1).max(ITEM_LIMITS.maxDiscCount)),
  size: optional(VinylSize),
  speed: optional(VinylSpeed),
  releaseKind: optional(ReleaseKind),
  reissue: z.boolean().default(false),
  formatNotes: optionalText(ITEM_LIMITS.text),
  /** EAN or UPC: digits only. */
  barcode: optional(
    z
      .string()
      .trim()
      .regex(/^\d*$/)
      .max(ITEM_LIMITS.barcode)
      .transform((value) => value || null),
  ),
});
export type VinylDetailsInput = z.input<typeof VinylDetailsInput>;

/**
 * `POST /api/collections/{id}/items`: a new item. Only the type, the title and the ownership
 * status are required.
 */
export const CreateItem = z.discriminatedUnion('itemType', [
  ItemFieldsInput.extend({ itemType: z.literal('book'), book: BookDetailsInput }),
  ItemFieldsInput.extend({ itemType: z.literal('vinyl'), vinyl: VinylDetailsInput }),
]);
/** The body as sent: optional fields may be left out. */
export type CreateItemRequest = z.input<typeof CreateItem>;
/** The body as parsed: every optional field present, `null` when empty. */
export type CreateItem = z.output<typeof CreateItem>;

/** The `{id}` of the `/api/items/{id}` routes. */
export const ItemParams = z.object({ id: z.uuid() });
export type ItemParams = z.infer<typeof ItemParams>;

/** What the item is, per type, as read. */
export const BookDetails = z.object({
  subtitle: z.string().nullable(),
  publisher: z.string().nullable(),
  year: z.number().int().nullable(),
  language: z.string().nullable(),
  pageCount: z.number().int().nullable(),
  series: z.string().nullable(),
  volumeNumber: z.string().nullable(),
  binding: Binding.nullable(),
  /** 13 digits, unhyphenated. */
  isbn13: z.string().nullable(),
});
export type BookDetails = z.infer<typeof BookDetails>;

export const VinylDetails = z.object({
  label: z.string().nullable(),
  catalogueNumber: z.string().nullable(),
  country: z.string().nullable(),
  year: z.number().int().nullable(),
  originalYear: z.number().int().nullable(),
  discCount: z.number().int().nullable(),
  size: VinylSize.nullable(),
  speed: VinylSpeed.nullable(),
  releaseKind: ReleaseKind.nullable(),
  reissue: z.boolean(),
  formatNotes: z.string().nullable(),
  barcode: z.string().nullable(),
});
export type VinylDetails = z.infer<typeof VinylDetails>;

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
