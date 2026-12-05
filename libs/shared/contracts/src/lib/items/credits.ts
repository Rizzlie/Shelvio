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
  /** Credits on one item. */
  credits: 50,
} as const;

/** A creator's name as stored: Unicode NFC, trimmed, whitespace runs collapsed to one space. */
export const normaliseCreatorName = (name: string): string =>
  name.normalize('NFC').replace(/\s+/g, ' ').trim();

/** A name typed for a creator, normalised, then 1–300 characters. */
const CreatorNameInput = z
  .string()
  .transform(normaliseCreatorName)
  .pipe(z.string().min(1).max(CREATOR_LIMITS.name));

/** One credit of `CreateItem`: an existing creator, or a new one ("Utwórz „…”"), with a role. */
export const CreditInput = z.union([
  z.object({ creatorId: z.uuid(), role: CreditRole }),
  z.object({
    /** Always creates a new creator, even when one with this name exists. */
    newCreator: z.object({
      name: CreatorNameInput,
      /** Empty or absent: the creator sorts by its name. */
      sortName: z
        .string()
        .transform(normaliseCreatorName)
        .pipe(z.string().max(CREATOR_LIMITS.name))
        .nullish()
        .transform((value) => value || null),
    }),
    role: CreditRole,
  }),
]);
export type CreditInput = z.output<typeof CreditInput>;

/** The item's credits in the printed order. */
export const CreditsInput = z.array(CreditInput).max(CREATOR_LIMITS.credits).default([]);

/** A creator as everyone reads it. Nobody but the operator renames one. */
export const Creator = z.object({
  id: z.uuid(),
  name: z.string(),
  /** How the creator sorts ("Tokarczuk, Olga"); `null` when by its name. */
  sortName: z.string().nullable(),
});
export type Creator = z.infer<typeof Creator>;

/** One credit of an item; `position` counts from 0 in the printed order. */
export const Credit = z.object({
  creator: Creator,
  role: CreditRole,
  position: z.number().int().min(0),
});
export type Credit = z.infer<typeof Credit>;

/** The most creators the autocomplete offers at once. */
export const CREATOR_SEARCH_LIMIT = 10;

/** `GET /api/creators?query=`: what the person typed into the creator autocomplete. */
export const CreatorsQuery = z.object({
  query: z.string().trim().min(1).max(CREATOR_LIMITS.name),
});
export type CreatorsQuery = z.infer<typeof CreatorsQuery>;
