import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { CollectionRole } from '@shelvio/shared/contracts';

/** How each role is named in the interface, in the `collections` scope. */
export const ROLE_KEYS = {
  owner: marker('roles.owner', undefined, 'collections'),
} as const satisfies Record<CollectionRole, string>;
