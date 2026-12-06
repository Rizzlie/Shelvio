import { ORGANISATION_LIMITS } from '@shelvio/shared/contracts';
import { sql } from 'drizzle-orm';
import { check, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { primaryId, timestamps } from '../../columns';
import { collections } from '../collections';
import { trimmedText } from './columns';

/**
 * Where items stand at home, per collection. An item stands on at most one (`items.shelf_id`).
 * Hard-deleted (ADR-0003): its items stay, without a shelf. Shelves go with their collection
 * when it is hard-deleted (account deletion).
 */
export const shelves = pgTable(
  'shelves',
  {
    id: primaryId(),
    collectionId: uuid()
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
    /** Trimmed, 1–50 characters, unique in the collection ignoring case. */
    name: text().notNull(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('shelves_collection_id_name_key').on(t.collectionId, sql`lower(${t.name})`),
    check('shelves_name_check', trimmedText(t.name, ORGANISATION_LIMITS.name)),
  ],
);
