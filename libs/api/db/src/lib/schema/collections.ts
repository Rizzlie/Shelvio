import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { primaryId, timestamps } from '../columns';
import { users } from './identity';

/**
 * Collections & Access's tables. Only `@shelvio/api/collections/domain` reads or writes them;
 * other modules go through its operations.
 */

/**
 * Named sets of items, each belonging to one owner. Deleting one only marks it (`deleted_at`,
 * ADR-0003); every read skips marked rows, so the indexes serving reads are partial.
 */
export const collections = pgTable(
  'collections',
  {
    id: primaryId(),
    ownerUserId: uuid()
      .notNull()
      .references(() => users.id),
    /** Trimmed, 1–80 characters, not unique: two collections may share a name. */
    name: text().notNull(),
    ...timestamps(),
    deletedAt: timestamp({ withTimezone: true }),
    deletedByUserId: uuid().references(() => users.id),
  },
  (t) => [
    index('collections_owner_user_id_idx')
      .on(t.ownerUserId)
      .where(sql`${t.deletedAt} IS NULL`),
    check(
      'collections_name_check',
      sql`${t.name} = btrim(${t.name}) AND char_length(${t.name}) BETWEEN 1 AND 80`,
    ),
    check(
      'collections_deleted_check',
      sql`(${t.deletedAt} IS NULL) = (${t.deletedByUserId} IS NULL)`,
    ),
  ],
);
