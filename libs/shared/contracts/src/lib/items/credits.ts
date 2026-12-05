import * as z from 'zod';
import type { ItemType } from './item-fields';

/*
 * Creators and the credits that tie them to items: who wrote, translated or performed it, in
 * the printed order.
 */

/** What a creator did on an item. */
export const CreditRole = z.enum(['author', 'translator', 'artist']);
export type CreditRole = z.infer<typeof CreditRole>;

/**
 * The roles each item type credits, in the order the role select lists them; the first is the
 * default for a new credit. Catalog refuses any other with `item.roleNotAllowed`.
 */
export const CREDIT_ROLES = {
  book: ['author', 'translator'],
  vinyl: ['artist'],
} as const satisfies Record<ItemType, readonly CreditRole[]>;

/** Limits shared by the contracts and the database's CHECKs. */
export const CREATOR_LIMITS = {
  /** A creator's name and sort name, trimmed. */
  name: 300,
} as const;
