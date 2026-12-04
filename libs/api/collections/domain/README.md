# api-collections-domain

`@shelvio/api/collections/domain` (`scope:api`, `type:domain`): the Collections & Access module's domain operations (ADR-0001). Collections, and the question every other module asks before it touches one: "may this actor do this in this collection?". Plain TypeScript with Drizzle persistence inside and no Nest imports, so the REST adapter (`@shelvio/api/collections/feature`) and the later MCP server call the same code.

Collections & Access owns the `collections` table in `@shelvio/api/db`; no other module touches it.

## Operations

`new Collections({ db, clock })`:

- `createCollection(actor, { name })` → `Collection` (`{ id, name, role }`). The actor becomes the Owner.
- `renameCollection(actor, id, { name })` → `Collection`. Needs `collection:manage`.
- `deleteCollection(actor, id)` needs `collection:manage`. It only sets `deleted_at` and `deleted_by_user_id` (ADR-0003). From then on every operation treats the collection, and later the items in it, as gone.
- `getCollection(actor, id)` → `Collection`. Needs `collection:view`.
- `listCollections(actor)` → every collection the actor may see, in Polish alphabetical order by name (ICU `pl`), ties by id.
- `listCollectionsWhere(actor, action)` → the collections where the actor may do `action`, in the same order: add targets and move targets (`item:edit`), the duplicate scope.
- `assertCan(actor, id, action)` → the actor's role there. Every Catalog operation starts with it.
- `canSeePurchaseDetails(actor, id)` → whether the items' purchase price and date are part of what the actor reads.

A name is trimmed, then must be 1–80 characters (`CollectionName` in `@shelvio/shared/contracts`). Otherwise the operation throws `ValidationFailed('common.invalid', { field: 'name' })`. Names aren't unique.

No access, a deleted collection, an unknown id and an id that isn't a UUID all give the same `NotFound('common.notFound')`, so nobody learns that someone else's collection exists. Access with a role too weak for the action is `Forbidden('common.forbidden')`. Only `mvp-sharing` can make that happen, because it adds the Contributor and Viewer roles.

## Access

`COLLECTION_ACTIONS` is a closed set: `collection:view`, `collection:manage`, `item:edit`, `organisation:manage`. `ROLE_PERMISSIONS` maps each role to the actions it allows and to whether it sees purchase details. In `mvp-catalog` the Owner is the only role, and it allows everything. `mvp-sharing` adds rows to that table and the Shares to the query of accessible collections. Callers don't change.

## Tests

Integration tests against a real Postgres (Testcontainers) with a fake clock. Run `nx test api-collections-domain` with Docker running.
