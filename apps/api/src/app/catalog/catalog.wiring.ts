import { CatalogModule } from '@shelvio/api/catalog/feature';
import { Collections } from '@shelvio/api/collections/domain';
import { createDatabase } from '@shelvio/api/db';
import type { Pool } from 'pg';
import { collectionsModule } from '../collections/collections.wiring';
import { DATABASE_POOL, DatabaseModule } from '../database/database.module';
import { identityModule } from '../identity/identity.wiring';

/** Catalog, wired to the app's database and Collections & Access, behind Identity's session guard. */
export const catalogModule = CatalogModule.forRootAsync({
  imports: [DatabaseModule, identityModule, collectionsModule],
  inject: [DATABASE_POOL, Collections],
  useFactory: (pool: Pool, collections: Collections) => ({ db: createDatabase(pool), collections }),
});
