import { ITEM_LIMITS } from '@shelvio/shared/contracts';
import { type SQL, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

/* CHECK conditions Catalog's tables share. */

/** Trimmed, at most `max` characters, and not empty when present. */
export const trimmedText = (column: AnyPgColumn, max: number): SQL =>
  sql`${column} = btrim(${column}) AND char_length(${column}) BETWEEN 1 AND ${sql.raw(String(max))}`;

/** A year in the range the contracts accept. */
export const yearRange = (column: AnyPgColumn): SQL =>
  sql`${column} BETWEEN ${sql.raw(String(ITEM_LIMITS.minYear))} AND ${sql.raw(String(ITEM_LIMITS.maxYear))}`;
