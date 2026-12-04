import { collections, type Database, users } from '@shelvio/api/db';
import { eq } from 'drizzle-orm';
import { e2eAccounts } from '../accounts';

/**
 * `mvp-catalog`'s part: the collection "Dom", owned by `owner`, for read-only tests. Tests that
 * change data create their own collection. Its shelves, tags and items come with their tickets.
 */
export async function seedCatalog(tx: Database): Promise<void> {
  const [owner] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.googleSub, e2eAccounts.owner.sub));
  await tx.insert(collections).values({ ownerUserId: owner.id, name: 'Dom' });
}
