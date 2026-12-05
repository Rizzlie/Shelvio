import { type Database, genres, itemGenres } from '@shelvio/api/db';
import { ValidationFailed } from '@shelvio/api/errors';
import type { Genre, ItemType } from '@shelvio/shared/contracts';
import { and, asc, eq, inArray } from 'drizzle-orm';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/** The columns a `Genre` reads, its name in the only language there is. */
const genreColumns = { id: genres.id, slug: genres.slug, name: genres.namePl };

/**
 * Refuses a genre from another item type's list (`item.genreWrongType`) and an unknown one
 * (`common.invalid`). A retired genre passes: an edit sends back what the item already has.
 */
export async function checkGenres(
  tx: Transaction,
  itemType: ItemType,
  genreIds: readonly string[],
): Promise<void> {
  if (!genreIds.length) return;
  const found = await tx
    .select({ id: genres.id, itemType: genres.itemType })
    .from(genres)
    .where(inArray(genres.id, [...genreIds]));
  const typeOf = new Map(found.map((genre) => [genre.id, genre.itemType]));
  const unknown = genreIds.find((id) => !typeOf.has(id));
  if (unknown) throw new ValidationFailed('common.invalid', { field: 'genreIds' });
  const wrongType = genreIds.find((id) => typeOf.get(id) !== itemType);
  if (wrongType) {
    throw new ValidationFailed('item.genreWrongType', { field: 'genreIds', genreId: wrongType });
  }
}

/** Replaces the item's genres with `genreIds`. */
export async function writeGenres(
  tx: Transaction,
  itemId: string,
  genreIds: readonly string[],
): Promise<void> {
  await tx.delete(itemGenres).where(eq(itemGenres.itemId, itemId));
  if (!genreIds.length) return;
  await tx.insert(itemGenres).values(genreIds.map((genreId) => ({ itemId, genreId })));
}

/** `itemType`'s list as the picker offers it: in order, without retired genres. */
export function listGenres(db: Pick<Database, 'select'>, itemType: ItemType): Promise<Genre[]> {
  return db
    .select(genreColumns)
    .from(genres)
    .where(and(eq(genres.itemType, itemType), eq(genres.retired, false)))
    .orderBy(asc(genres.sortOrder));
}

/** The item's genres in their list's order, retired ones included. */
export function loadGenres(db: Pick<Database, 'select'>, itemId: string): Promise<Genre[]> {
  return db
    .select(genreColumns)
    .from(itemGenres)
    .innerJoin(genres, eq(genres.id, itemGenres.genreId))
    .where(eq(itemGenres.itemId, itemId))
    .orderBy(asc(genres.sortOrder));
}
