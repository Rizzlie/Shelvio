import { bookDetails, type Database, items, vinylDetails } from '@shelvio/api/db';
import type { Collection, Duplicate, EditionIds } from '@shelvio/shared/contracts';
import { and, asc, eq, inArray, isNull, ne, or, type SQL } from 'drizzle-orm';

type Select = Pick<Database, 'select'>;

/** The condition `of` an ID, or none when the ID isn't given. */
const when = <T>(id: T | undefined, of: (id: T) => SQL): SQL | undefined =>
  id === undefined ? undefined : of(id);

/** Books, and records, whose details meet `condition`, found through the ID's own index. */
const booksWhere = (db: Select, condition: SQL) =>
  inArray(items.id, db.select({ id: bookDetails.itemId }).from(bookDetails).where(condition));
const recordsWhere = (db: Select, condition: SQL) =>
  inArray(items.id, db.select({ id: vinylDetails.itemId }).from(vinylDetails).where(condition));

/** Items any of the IDs given names; `undefined` when none is given. */
const sameEdition = (
  db: Select,
  { isbn13, discogsReleaseId, musicbrainzReleaseId }: EditionIds,
): SQL | undefined =>
  or(
    when(isbn13, (id) => booksWhere(db, eq(bookDetails.isbn13, id))),
    when(discogsReleaseId, (id) => recordsWhere(db, eq(vinylDetails.discogsReleaseId, id))),
    when(musicbrainzReleaseId, (id) => recordsWhere(db, eq(vinylDetails.musicbrainzReleaseId, id))),
  );

/** Owned items first, the oldest first among each. */
const ownedFirst = [asc(ne(items.ownershipStatus, 'owned')), asc(items.id)];

/**
 * The live items of `collections` that any of `ids` names, except `excludeItemId`: owned ones
 * first. None when no ID is given.
 */
export async function findDuplicates(
  db: Select,
  collections: readonly Collection[],
  ids: EditionIds,
  excludeItemId?: string,
): Promise<Duplicate[]> {
  const matches = sameEdition(db, ids);
  // Without a condition the query would answer every item.
  if (!matches) return [];
  const named = new Map(collections.map(({ id, name }) => [id, { id, name }]));
  const rows = await db
    .select({
      itemId: items.id,
      title: items.title,
      collectionId: items.collectionId,
      ownershipStatus: items.ownershipStatus,
    })
    .from(items)
    .where(
      and(
        inArray(items.collectionId, [...named.keys()]),
        isNull(items.deletedAt),
        matches,
        excludeItemId === undefined ? undefined : ne(items.id, excludeItemId),
      ),
    )
    .orderBy(...ownedFirst);
  return rows.flatMap(({ collectionId, ...item }) => {
    const collection = named.get(collectionId);
    return collection ? [{ ...item, collection }] : [];
  });
}
