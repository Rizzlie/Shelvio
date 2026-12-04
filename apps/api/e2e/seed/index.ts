import { createDatabase, type Database } from '@shelvio/api/db';
import { Pool } from 'pg';
import { seedCatalog } from './catalog';
import { seedIdentity } from './identity';

/**
 * One spec's part of the e2e seed. Parts run in order inside one transaction, so a later part can
 * build on an earlier one (the collection `mvp-catalog` seeds belongs to Identity's `owner`).
 */
export type SeedPart = (tx: Database) => Promise<void>;

/** `mvp-sharing` appends the Shares and the Invitation. */
const SEED_PARTS: readonly SeedPart[] = [seedIdentity, seedCatalog];

/** Seeds a freshly migrated e2e database. Run once per run, before the API starts. */
export async function seed(databaseUrl: string): Promise<void> {
  const pool = new Pool({ connectionString: databaseUrl });
  try {
    await createDatabase(pool).transaction(async (tx) => {
      for (const part of SEED_PARTS) await part(tx);
    });
  } finally {
    await pool.end();
  }
}
