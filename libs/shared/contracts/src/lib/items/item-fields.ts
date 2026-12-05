import * as z from 'zod';

/*
 * What every item has, whatever its type (ADR-0002), and the limits shared by the contracts,
 * the form and the database's CHECKs. Each type's own fields live in its file (`book.ts`,
 * `vinyl.ts`).
 */

export const ItemType = z.enum(['book', 'vinyl']);
export type ItemType = z.infer<typeof ItemType>;

/** Exactly two statuses: Mam and Chcę mieć. */
export const OwnershipStatus = z.enum(['owned', 'wanted']);
export type OwnershipStatus = z.infer<typeof OwnershipStatus>;

/** How much a wanted item is wanted. */
export const Priority = z.enum(['low', 'medium', 'high']);
export type Priority = z.infer<typeof Priority>;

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
