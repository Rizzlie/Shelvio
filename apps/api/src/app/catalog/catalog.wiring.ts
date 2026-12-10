import { CatalogModule } from '@shelvio/api/catalog/feature';
import type { Clock } from '@shelvio/api/clock';
import { Collections } from '@shelvio/api/collections/domain';
import { createDatabase } from '@shelvio/api/db';
import { Lookup } from '@shelvio/api/lookup/domain';
import { Media } from '@shelvio/api/media/domain';
import type { Pool } from 'pg';
import { CLOCK } from '../clock';
import { collectionsModule } from '../collections/collections.wiring';
import { DATABASE_POOL, DatabaseModule } from '../database/database.module';
import { identityModule } from '../identity/identity.wiring';
import { lookupModule } from '../lookup/lookup.wiring';
import { mediaModule } from '../media/media.wiring';

/**
 * Catalog, wired to the app's database, clock, Collections & Access, Media and Metadata Lookup,
 * behind Identity's session guard.
 */
export const catalogModule = CatalogModule.forRootAsync({
  imports: [DatabaseModule, identityModule, collectionsModule, mediaModule, lookupModule],
  inject: [DATABASE_POOL, CLOCK, Collections, Media, Lookup],
  useFactory: (
    pool: Pool,
    clock: Clock,
    collections: Collections,
    media: Media,
    lookup: Lookup,
  ) => ({ db: createDatabase(pool), clock, collections, media, lookup }),
});
