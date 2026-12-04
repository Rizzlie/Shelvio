import { createHash, randomBytes } from 'node:crypto';
import { type Database, sessions, users } from '@shelvio/api/db';

/**
 * A person with an account and a live session, written straight into the database, so an HTTP
 * test that isn't about signing in can skip the Google round trip. Returns their user id and the
 * `Cookie` header that carries the session. Mirrors Identity's storage: a SHA-256 hex hash of the
 * token in `sessions.token_hash`.
 */
export async function signedIn(
  db: Database,
  name: string,
): Promise<{ userId: string; cookie: string }> {
  const [user] = await db
    .insert(users)
    .values({ googleSub: `sub-${name}`, email: `${name}@example.test`, name })
    .returning({ id: users.id });
  const token = randomBytes(32).toString('base64url');
  const now = new Date();
  await db.insert(sessions).values({
    userId: user.id,
    tokenHash: createHash('sha256').update(token).digest('hex'),
    expiresAt: new Date(now.getTime() + 24 * 60 * 60_000),
    lastRefreshedAt: now,
  });
  return { userId: user.id, cookie: `__Host-session=${token}` };
}
