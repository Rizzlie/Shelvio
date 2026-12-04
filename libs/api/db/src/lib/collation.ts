import { type AnyColumn, type SQL, sql } from 'drizzle-orm';

/**
 * `column` in Polish alphabetical order (Ą after A, Ł after L, case ignored before accents), for
 * `orderBy`. ICU's `pl` collation ships with the Postgres images Shelvio runs on.
 */
export const polishOrder = (column: AnyColumn): SQL => sql`${column} COLLATE "pl-x-icu"`;
