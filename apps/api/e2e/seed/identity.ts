import { type Database, users } from '@shelvio/api/db';
import { type E2eAccountName, e2eAccounts } from '../accounts';

/**
 * Accounts that already have a Shelvio user, recognised by `sub` when they sign in. `owner` is
 * also in the e2e allowlist; `invited` and `outsider` have no user.
 */
const EXISTING_USERS: readonly E2eAccountName[] = ['owner', 'contributor', 'viewer'];

export async function seedIdentity(tx: Database): Promise<void> {
  await tx.insert(users).values(
    EXISTING_USERS.map((name) => {
      const account = e2eAccounts[name];
      return {
        googleSub: account.sub,
        email: account.email,
        name: account.name,
        avatarUrl: account.picture,
      };
    }),
  );
}
