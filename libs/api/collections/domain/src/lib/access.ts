import type { CollectionRole } from '@shelvio/shared/contracts';

/**
 * Everything an operation may ask Collections & Access about a collection: a closed set, so
 * `mvp-sharing` only changes which roles allow which action, never the callers.
 */
export const COLLECTION_ACTIONS = [
  /** See the collection and its items. */
  'collection:view',
  /** Rename or delete the collection; later, manage who has access. */
  'collection:manage',
  /** Add, edit, move and delete items, and their photos. */
  'item:edit',
  /** Manage the collection's shelves and tags. */
  'organisation:manage',
] as const;
export type CollectionAction = (typeof COLLECTION_ACTIONS)[number];

interface RolePermissions {
  readonly actions: readonly CollectionAction[];
  /** Whether purchase price and date are part of what this role reads. */
  readonly seesPurchaseDetails: boolean;
}

/** What each role may do. `mvp-sharing` adds Contributor and Viewer rows. */
export const ROLE_PERMISSIONS = {
  owner: { actions: COLLECTION_ACTIONS, seesPurchaseDetails: true },
} as const satisfies Record<CollectionRole, RolePermissions>;

export const roleAllows = (role: CollectionRole, action: CollectionAction): boolean =>
  (ROLE_PERMISSIONS[role].actions as readonly CollectionAction[]).includes(action);
