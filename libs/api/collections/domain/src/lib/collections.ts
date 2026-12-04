import type { Clock } from '@shelvio/api/clock';
import { collections, type Database, polishOrder } from '@shelvio/api/db';
import { Forbidden, NotFound, ValidationFailed } from '@shelvio/api/errors';
import type { Actor } from '@shelvio/api/identity/domain';
import { type Collection, CollectionName, type CollectionRole } from '@shelvio/shared/contracts';
import { and, eq, isNull, type SQL } from 'drizzle-orm';
import { validate as isUuid } from 'uuid';
import { type CollectionAction, ROLE_PERMISSIONS, roleAllows } from './access';

export interface CollectionsDependencies {
  db: Database;
  clock: Clock;
}

/** No access, a deleted collection or no collection at all: the caller can't tell which. */
const notFound = () => new NotFound('common.notFound');

/** A name that is empty or longer than 80 characters once trimmed. */
function validName(name: string): string {
  const parsed = CollectionName.safeParse(name);
  if (!parsed.success) throw new ValidationFailed('common.invalid', { field: 'name' });
  return parsed.data;
}

/** Collections that still exist. */
const live = isNull(collections.deletedAt);

/**
 * The rows the actor has access to, each with the actor's role in it. Owners only for now;
 * `mvp-sharing` adds the collections shared with the actor, with their Share's role.
 */
const accessibleTo = (actor: Actor) => ({
  where: and(live, eq(collections.ownerUserId, actor.userId)),
  role: (): CollectionRole => 'owner',
});

const toCollection = (row: { id: string; name: string }, role: CollectionRole): Collection => ({
  id: row.id,
  name: row.name,
  role,
});

/**
 * The Collections & Access module's domain operations: collections, and the one question every
 * other module asks before touching one, "may this actor do this here?" (ADR-0001).
 * HTTP-agnostic; the REST adapter lives in `@shelvio/api/collections/feature`.
 *
 * No access and a deleted collection are both `NotFound`; access with too weak a role is
 * `Forbidden` (only reachable once `mvp-sharing` adds roles below Owner).
 */
export class Collections {
  constructor(private readonly deps: CollectionsDependencies) {}

  /** Creates a collection with the actor as its Owner. */
  async createCollection(actor: Actor, input: { name: string }): Promise<Collection> {
    const [row] = await this.deps.db
      .insert(collections)
      .values({ ownerUserId: actor.userId, name: validName(input.name) })
      .returning();
    return toCollection(row, 'owner');
  }

  /** Renames a collection (`collection:manage`). */
  async renameCollection(actor: Actor, id: string, input: { name: string }): Promise<Collection> {
    const name = validName(input.name);
    const role = await this.assertCan(actor, id, 'collection:manage');
    const [row] = await this.deps.db
      .update(collections)
      .set({ name })
      .where(eq(collections.id, id))
      .returning();
    return toCollection(row, role);
  }

  /**
   * Deletes a collection (`collection:manage`) by marking it (ADR-0003): from then on every
   * operation treats it, and the items in it, as gone.
   */
  async deleteCollection(actor: Actor, id: string): Promise<void> {
    await this.assertCan(actor, id, 'collection:manage');
    await this.deps.db
      .update(collections)
      .set({ deletedAt: this.deps.clock.now(), deletedByUserId: actor.userId })
      .where(eq(collections.id, id));
  }

  /** One collection the actor may see (`collection:view`). */
  async getCollection(actor: Actor, id: string): Promise<Collection> {
    // An id that isn't a UUID names nothing; Postgres would refuse to compare it.
    if (!isUuid(id)) throw notFound();
    const [collection] = await this.find(actor, eq(collections.id, id));
    if (!collection || !roleAllows(collection.role, 'collection:view')) throw notFound();
    return collection;
  }

  /** Every collection the actor has access to, in Polish alphabetical order by name. */
  listCollections(actor: Actor): Promise<Collection[]> {
    return this.listCollectionsWhere(actor, 'collection:view');
  }

  /**
   * The collections where the actor may do `action`, in Polish alphabetical order by name: add
   * targets (`item:edit`), move targets, the duplicate scope.
   */
  async listCollectionsWhere(actor: Actor, action: CollectionAction): Promise<Collection[]> {
    const accessible = await this.find(actor);
    return accessible.filter((collection) => roleAllows(collection.role, action));
  }

  /**
   * Lets the operation go on only if the actor may do `action` in the collection, and returns the
   * actor's role there. `NotFound` without access (or for a deleted collection), `Forbidden` when
   * the actor's role doesn't allow the action.
   */
  async assertCan(actor: Actor, id: string, action: CollectionAction): Promise<CollectionRole> {
    const { role } = await this.getCollection(actor, id);
    if (!roleAllows(role, action)) throw new Forbidden('common.forbidden');
    return role;
  }

  /** Whether the actor reads purchase price and date of the items in this collection. */
  async canSeePurchaseDetails(actor: Actor, id: string): Promise<boolean> {
    const { role } = await this.getCollection(actor, id);
    return ROLE_PERMISSIONS[role].seesPurchaseDetails;
  }

  /** The actor's accessible collections matching `filter`, sorted by name. */
  private async find(actor: Actor, filter?: SQL): Promise<Collection[]> {
    const access = accessibleTo(actor);
    const rows = await this.deps.db
      .select({ id: collections.id, name: collections.name })
      .from(collections)
      .where(and(access.where, filter))
      .orderBy(polishOrder(collections.name), collections.id);
    return rows.map((row) => toCollection(row, access.role()));
  }
}
