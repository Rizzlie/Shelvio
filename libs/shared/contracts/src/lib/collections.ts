import * as z from 'zod';

/**
 * The actor's role in a collection. In `mvp-catalog` only the Owner has access; `mvp-sharing`
 * adds Contributor and Viewer.
 */
export const CollectionRole = z.enum(['owner']);
export type CollectionRole = z.infer<typeof CollectionRole>;

/** A collection's name as typed: trimmed, then 1–80 characters. Not unique. */
export const CollectionName = z.string().trim().min(1).max(80);

/** A collection the actor has access to, with the actor's role in it. */
export const Collection = z.object({
  id: z.uuid(),
  name: z.string(),
  role: CollectionRole,
});
export type Collection = z.infer<typeof Collection>;

/** `GET /api/collections`: the actor's collections in Polish alphabetical order by name. */
export const CollectionList = z.array(Collection);
export type CollectionList = z.infer<typeof CollectionList>;

/** `POST /api/collections` (create; the actor becomes its Owner). */
export const CreateCollection = z.object({ name: CollectionName });
export type CreateCollection = z.infer<typeof CreateCollection>;

/** `PATCH /api/collections/{id}` (rename; Owner only). */
export const RenameCollection = z.object({ name: CollectionName });
export type RenameCollection = z.infer<typeof RenameCollection>;

/** The `{id}` of the `/api/collections/{id}` routes. */
export const CollectionParams = z.object({ id: z.uuid() });
export type CollectionParams = z.infer<typeof CollectionParams>;
