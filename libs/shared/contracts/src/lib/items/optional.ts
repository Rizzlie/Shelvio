import * as z from 'zod';
import { ITEM_LIMITS } from './item-fields';

/* Building blocks of the input schemas. Not exported from the library. */

/** Optional text: trimmed; empty or absent is `null`. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);

/** An optional value of `schema`; absent is `null`. */
export const optional = <T extends z.ZodType>(schema: T) =>
  schema.nullish().transform((value) => value ?? null);

/** A year in the range the contracts accept. */
export const year = z.number().int().min(ITEM_LIMITS.minYear).max(ITEM_LIMITS.maxYear);
