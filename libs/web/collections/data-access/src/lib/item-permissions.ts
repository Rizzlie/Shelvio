import type { CollectionRole } from '@shelvio/shared/contracts';

/**
 * The roles that may add, edit and delete items in a collection (`item:edit` on the API).
 * `mvp-sharing` adds the Contributor (yes) and the Viewer (no).
 */
const EDITS_ITEMS = { owner: true } as const satisfies Record<CollectionRole, boolean>;

/** Whether someone with `role` in a collection may add, edit and delete its items. */
export const canEditItems = (role: CollectionRole): boolean => EDITS_ITEMS[role];
