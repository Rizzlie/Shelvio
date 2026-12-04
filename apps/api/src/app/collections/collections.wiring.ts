import type { Clock } from '@shelvio/api/clock';
import { CollectionsModule } from '@shelvio/api/collections/feature';
import { createDatabase } from '@shelvio/api/db';
import type { Pool } from 'pg';
import { CLOCK } from '../clock';
import { DATABASE_POOL, DatabaseModule } from '../database/database.module';
import { identityModule } from '../identity/identity.wiring';

/** Collections & Access, wired to the app's database and clock, behind Identity's session guard. */
export const collectionsModule = CollectionsModule.forRootAsync({
  imports: [DatabaseModule, identityModule],
  inject: [DATABASE_POOL, CLOCK],
  useFactory: (pool: Pool, clock: Clock) => ({ db: createDatabase(pool), clock }),
});
