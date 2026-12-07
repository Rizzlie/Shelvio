import type { Collections } from '@shelvio/api/collections/domain';
import { type Database, items, itemTags, polishOrder, shelves, tags } from '@shelvio/api/db';
import { Conflict, NotFound, ValidationFailed } from '@shelvio/api/errors';
import type { Actor } from '@shelvio/api/identity/domain';
import {
  type ErrorCode,
  OrganisationName,
  type OrganisationList,
  type SaveOrganisationEntry,
  type Shelf,
  type Tag,
} from '@shelvio/shared/contracts';
import { and, count, eq, inArray, isNull, type SQL, sql, type SQLWrapper } from 'drizzle-orm';
import { validate as isUuid } from 'uuid';

/**
 * `shelves` and `tags` have the same columns. Drizzle's builders can't take a union of tables,
 * so both are typed as `shelves`; the queries name whichever table the kind holds.
 */
type OrganisationTable = typeof shelves;

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/** What sets shelves and tags apart; everything else about them is the same. */
export interface OrganisationKind {
  table: OrganisationTable;
  /** The unique index on `(collection_id, lower(name))`. */
  uniqueName: string;
  nameTaken: ErrorCode;
  /** How many live items use the row of the outer query. */
  itemCount: (db: Pick<Database, 'select'>) => SQL<number>;
}

/** Items that are not deleted. */
const live = isNull(items.deletedAt);

/** A correlated count, as a number. */
const subquery = (query: SQL | { getSQL(): SQL }) => sql<number>`(${query})`.mapWith(Number);

export const SHELF: OrganisationKind = {
  table: shelves,
  uniqueName: 'shelves_collection_id_name_key',
  nameTaken: 'shelf.nameTaken',
  itemCount: (db) =>
    subquery(
      db
        .select({ n: count() })
        .from(items)
        .where(and(eq(items.shelfId, shelves.id), live)),
    ),
};

export const TAG: OrganisationKind = {
  table: tags as unknown as OrganisationTable,
  uniqueName: 'tags_collection_id_name_key',
  nameTaken: 'tag.nameTaken',
  itemCount: (db) =>
    subquery(
      db
        .select({ n: count() })
        .from(itemTags)
        .innerJoin(items, eq(items.id, itemTags.itemId))
        .where(and(eq(itemTags.tagId, tags.id), live)),
    ),
};

/** No such shelf or tag, or one in a collection the actor can't see. */
const notFound = () => new NotFound('common.notFound');

/** A name that is empty or longer than 50 characters once trimmed. */
function validName({ name }: SaveOrganisationEntry): string {
  const parsed = OrganisationName.safeParse(name);
  if (!parsed.success) throw new ValidationFailed('common.invalid', { field: 'name' });
  return parsed.data;
}

/** Whether `error` is Postgres refusing a duplicate in the unique index `constraint`. */
const violates = (error: unknown, constraint: string): boolean => {
  const cause = (error as Error | undefined)?.cause as
    { code?: string; constraint?: string } | undefined;
  return cause?.code === '23505' && cause.constraint === constraint;
};

/**
 * One collection's shelves or tags (`organisation:manage` for every change): the same
 * operations for both kinds. Deleting one hard-deletes it (ADR-0003); the database then clears
 * `items.shelf_id` or drops the `item_tags` links, without touching the items' `updated_*`.
 */
export class Organisation {
  constructor(
    private readonly kind: OrganisationKind,
    private readonly deps: { db: Database; collections: Collections },
  ) {}

  /** The collection's entries with their live items, in Polish alphabetical order. */
  async list(actor: Actor, collectionId: string): Promise<OrganisationList> {
    await this.deps.collections.assertCan(actor, collectionId, 'collection:view');
    const { table, itemCount } = this.kind;
    const { db } = this.deps;
    return db
      .select({ id: table.id, name: table.name, itemCount: itemCount(db) })
      .from(table)
      .where(eq(table.collectionId, collectionId))
      .orderBy(polishOrder(table.name), table.id);
  }

  async create(
    actor: Actor,
    collectionId: string,
    input: SaveOrganisationEntry,
  ): Promise<Shelf | Tag> {
    const name = validName(input);
    await this.deps.collections.assertCan(actor, collectionId, 'organisation:manage');
    const { table } = this.kind;
    const [row] = await this.unique(
      this.deps.db
        .insert(table)
        .values({ collectionId, name })
        .returning({ id: table.id, name: table.name }),
    );
    return row;
  }

  async rename(actor: Actor, id: string, input: SaveOrganisationEntry): Promise<Shelf | Tag> {
    const name = validName(input);
    await this.assertCanManage(actor, id);
    const { table } = this.kind;
    const [row] = await this.unique(
      this.deps.db
        .update(table)
        .set({ name })
        .where(eq(table.id, id))
        .returning({ id: table.id, name: table.name }),
    );
    return row;
  }

  async delete(actor: Actor, id: string): Promise<void> {
    await this.assertCanManage(actor, id);
    const { table } = this.kind;
    await this.deps.db.delete(table).where(eq(table.id, id));
  }

  /** Lets the change go on only if the actor may manage the entry's collection. */
  private async assertCanManage(actor: Actor, id: string): Promise<void> {
    // An id that isn't a UUID names nothing; Postgres would refuse to compare it.
    if (!isUuid(id)) throw notFound();
    const { table } = this.kind;
    const [row] = await this.deps.db
      .select({ collectionId: table.collectionId })
      .from(table)
      .where(eq(table.id, id));
    if (!row) throw notFound();
    await this.deps.collections.assertCan(actor, row.collectionId, 'organisation:manage');
  }

  /** Turns a name taken in the collection into `shelf.nameTaken` or `tag.nameTaken`. */
  private async unique<R>(write: Promise<R>): Promise<R> {
    try {
      return await write;
    } catch (error) {
      if (violates(error, this.kind.uniqueName)) {
        throw new Conflict(this.kind.nameTaken, { field: 'name' });
      }
      throw error;
    }
  }
}

/** What an item's shelf and tags are, as `CreateItem` gives them. */
export interface ItemOrganisation {
  shelfId: string | null;
  tagIds: readonly string[];
}

/**
 * Refuses a shelf or a tag of another collection than the item's (`organisation.otherCollection`)
 * and an unknown one (`common.invalid`).
 */
export async function checkOrganisation(
  tx: Transaction,
  collectionId: string,
  { shelfId, tagIds }: ItemOrganisation,
): Promise<void> {
  const [shelf] = shelfId
    ? await tx
        .select({ id: shelves.id, collectionId: shelves.collectionId })
        .from(shelves)
        .where(eq(shelves.id, shelfId))
    : [];
  const found = tagIds.length
    ? await tx
        .select({ id: tags.id, collectionId: tags.collectionId })
        .from(tags)
        .where(inArray(tags.id, [...tagIds]))
    : [];
  if (shelfId && !shelf) throw new ValidationFailed('common.invalid', { field: 'shelfId' });
  if (found.length !== tagIds.length)
    throw new ValidationFailed('common.invalid', { field: 'tagIds' });
  if (shelf && shelf.collectionId !== collectionId) {
    throw new ValidationFailed('organisation.otherCollection', { field: 'shelfId', shelfId });
  }
  const foreign = found.find((tag) => tag.collectionId !== collectionId);
  if (foreign) {
    throw new ValidationFailed('organisation.otherCollection', {
      field: 'tagIds',
      tagId: foreign.id,
    });
  }
}

/** Replaces the item's tags with `tagIds`. */
export async function writeTags(
  tx: Transaction,
  itemId: string,
  tagIds: readonly string[],
): Promise<void> {
  await tx.delete(itemTags).where(eq(itemTags.itemId, itemId));
  if (!tagIds.length) return;
  await tx.insert(itemTags).values(tagIds.map((tagId) => ({ itemId, tagId })));
}

/**
 * The item's tags as tags of `collectionId`, matched by name whatever its case; a name the
 * collection lacks becomes a new tag there. For moving the item, so its tags follow it.
 */
export async function matchTags(
  tx: Transaction,
  itemId: string,
  collectionId: string,
): Promise<string[]> {
  const names = (await loadTags(tx, itemId)).map(({ name }) => name);
  if (!names.length) return [];
  // A name taken whatever its case hits the unique index on `(collection_id, lower(name))`.
  await tx
    .insert(tags)
    .values(names.map((name) => ({ collectionId, name })))
    .onConflictDoNothing();
  const matched = await tx
    .select({ id: tags.id })
    .from(tags)
    .where(
      and(
        eq(tags.collectionId, collectionId),
        inArray(
          lower(tags.name),
          names.map((name) => lower(sql`${name}`)),
        ),
      ),
    );
  return matched.map(({ id }) => id);
}

/** Postgres' `lower()`, as the unique indexes on names fold case. */
const lower = (text: SQLWrapper) => sql`lower(${text})`;

/** The shelf an item stands on, if any. */
export async function loadShelf(
  db: Pick<Database, 'select'>,
  shelfId: string | null,
): Promise<Shelf | null> {
  if (!shelfId) return null;
  const [shelf] = await db
    .select({ id: shelves.id, name: shelves.name })
    .from(shelves)
    .where(eq(shelves.id, shelfId));
  return shelf ?? null;
}

/** The item's tags in Polish alphabetical order. */
export function loadTags(db: Pick<Database, 'select'>, itemId: string): Promise<Tag[]> {
  return db
    .select({ id: tags.id, name: tags.name })
    .from(itemTags)
    .innerJoin(tags, eq(tags.id, itemTags.tagId))
    .where(eq(itemTags.itemId, itemId))
    .orderBy(polishOrder(tags.name), tags.id);
}
