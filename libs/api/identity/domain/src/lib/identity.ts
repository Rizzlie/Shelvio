import { DAY_MS } from '@shelvio/api/clock';
import { type Database, sessions, signInAttempts, users } from '@shelvio/api/db';
import { Forbidden, NotFound, Unauthenticated } from '@shelvio/api/errors';
import { and, eq, gt, isNull, lt, lte } from 'drizzle-orm';
import * as client from 'openid-client';
import type { AccountHooks } from './account-hooks';
import type { Actor } from './actor';
import type { Clock } from './clock';
import type { GoogleOidc } from './google-oidc';
import { safeReturnTo } from './return-to';
import { hashSessionToken, newSessionToken } from './session-token';
import type { User } from './user';

/** Where Identity reports what the operator should know about; never given tokens or secrets. */
export interface IdentityLogger {
  warn(message: string): void;
}

export interface IdentityDependencies {
  db: Database;
  google: GoogleOidc;
  /** Emails that may sign up without an Invitation; compared lowercased. */
  signupAllowlist: readonly string[];
  accountHooks: AccountHooks;
  clock: Clock;
  logger: IdentityLogger;
}

/** A live session: who it acts for, and whether this request moved its expiry. */
export interface ResolvedSession {
  readonly actor: Actor;
  /**
   * Set when resolving the session slid it forward to this new expiry: hand the person the same
   * token again with the new lifetime (for HTTP, re-issue the cookie). Absent otherwise.
   */
  readonly extendedUntil?: Date;
}

/** What the operator sees before deleting an account. */
export interface AccountSummary {
  readonly id: string;
  readonly name: string | null;
  readonly email: string;
  /** Signed-in devices the deletion ends. */
  readonly sessionCount: number;
  /** What the account hooks report the deletion also removes (owned collections, …). */
  readonly lines: readonly string[];
}

export interface SignedIn {
  user: User;
  /** The validated path in the web app to go back to. */
  returnTo: string;
  /** The new session. Its raw token exists only here: hand it to the person, never store or log it. */
  session: { token: string; expiresAt: Date };
}

/** How long a started sign-in may take to come back from Google. */
const SIGN_IN_ATTEMPT_TTL_MS = 10 * 60_000;

/** How long a session lasts after the person's last activity on that device. */
const SESSION_TTL_MS = 30 * DAY_MS;

/**
 * How often an active session slides forward. Refreshing at most daily keeps ordinary requests
 * read-only, at the cost of a session ending up to a day before "30 days after the last activity".
 */
const SESSION_REFRESH_INTERVAL_MS = DAY_MS;

/** Fixed parts of every authorization request (spec "Identity module"). */
const AUTHORIZATION_PARAMS = {
  scope: 'openid email profile',
  // Lets a refused person pick another Google account instead of being signed in silently again.
  prompt: 'select_account',
  code_challenge_method: 'S256',
} as const;

/**
 * How `openid-client` rejects a callback: a failed check (state, nonce, ID token), an error
 * Google redirected back with, or an error answer from the token endpoint (such as a PKCE
 * mismatch or a used code).
 */
const SIGN_IN_PROTOCOL_ERRORS = [
  client.ClientError,
  client.AuthorizationResponseError,
  client.ResponseBodyError,
];

/**
 * Not signed in: a callback that doesn't prove a fresh, genuine Google sign-in, or a session token
 * that is unknown, expired or whose user is gone. Either way, the person signs in (again).
 */
const unauthenticated = () => new Unauthenticated('auth.unauthenticated');

/** An optional profile claim of the ID token, if Google sent it as a string. */
const stringClaim = (claims: client.IDToken, name: 'name' | 'picture'): string | null => {
  const value = claims[name];
  return typeof value === 'string' ? value : null;
};

/** The profile Google keeps for a person, as Shelvio stores it: refreshed on every sign-in. */
const googleProfile = (claims: client.IDToken) => ({
  name: stringClaim(claims, 'name'),
  avatarUrl: stringClaim(claims, 'picture'),
});

/** No live account has the email the operator gave: unknown, or already deleted. */
const accountNotFound = () => new NotFound('common.notFound');

/** A live account's row, by email compared lowercased. */
const liveWithEmail = (email: string) =>
  and(eq(users.email, email.toLowerCase()), isNull(users.deletedAt));

/** What is left of a deleted account: same id, so references keep pointing at it; no profile. */
const tombstone = (deletedAt: Date) => ({
  googleSub: null,
  email: null,
  name: null,
  avatarUrl: null,
  deletedAt,
});

const toUser = (row: typeof users.$inferSelect): User => ({
  id: row.id,
  // Live users always have an email; only tombstones (never returned here) lack one.
  email: row.email ?? '',
  name: row.name,
  avatarUrl: row.avatarUrl,
});

/**
 * The Identity module's domain operations: signing in with Google behind the admission gate,
 * sessions, the signed-in person's profile, and the operator's account deletion.
 * HTTP-agnostic; the REST adapter lives in `@shelvio/api/identity/feature`.
 */
export class Identity {
  private readonly allowlist: ReadonlySet<string>;

  constructor(private readonly deps: IdentityDependencies) {
    this.allowlist = new Set(deps.signupAllowlist.map((email) => email.toLowerCase()));
  }

  /**
   * Starts a Google sign-in and returns the URL to send the person to. The state, PKCE verifier
   * and nonce stay server-side, keyed by state, until the callback consumes them or they expire.
   */
  async beginSignIn({ returnTo }: { returnTo?: string }): Promise<URL> {
    const { db, google, clock } = this.deps;
    const now = clock.now();
    const attempt = {
      state: client.randomState(),
      nonce: client.randomNonce(),
      pkceCodeVerifier: client.randomPKCECodeVerifier(),
      returnTo: safeReturnTo(returnTo),
      expiresAt: new Date(now.getTime() + SIGN_IN_ATTEMPT_TTL_MS),
    };
    // Attempts nobody finished are worthless once expired; clearing them here keeps the table small.
    await db.delete(signInAttempts).where(lt(signInAttempts.expiresAt, now));
    await db.insert(signInAttempts).values(attempt);
    return client.buildAuthorizationUrl(await google.configuration(), {
      ...AUTHORIZATION_PARAMS,
      redirect_uri: google.redirectUri,
      state: attempt.state,
      nonce: attempt.nonce,
      code_challenge: await client.calculatePKCECodeChallenge(attempt.pkceCodeVerifier),
    });
  }

  /**
   * Finishes a sign-in from the query Google redirected back with. Refuses with
   * `Unauthenticated` when the callback doesn't prove a fresh Google sign-in (unknown, used or
   * expired state; PKCE or nonce mismatch; an error from Google), and with `Forbidden` when
   * Google hasn't verified the email (`auth.emailNotVerified`) or a new person isn't admitted
   * (`auth.inviteOnly`). A refusal stores nothing.
   */
  async completeSignIn(callbackParams: URLSearchParams): Promise<SignedIn> {
    const attempt = await this.consumeAttempt(callbackParams.get('state'));
    const claims = await this.exchangeCode(attempt, callbackParams);
    const { email, email_verified } = claims;
    if (email_verified !== true || typeof email !== 'string') {
      throw new Forbidden('auth.emailNotVerified');
    }
    const known = await this.findBySub(claims.sub);
    const user = known ? await this.refresh(known, claims, email) : await this.admit(claims, email);
    await this.deps.accountHooks.afterSignIn(user);
    return { user, returnTo: attempt.returnTo, session: await this.createSession(user) };
  }

  /**
   * The person a session token belongs to, or `Unauthenticated` for an unknown or expired token, or
   * one whose account was deleted. Sliding: a session last refreshed more than a day ago is extended
   * to 30 days from now (`extendedUntil`); otherwise nothing is written.
   */
  async resolveSession(token: string): Promise<ResolvedSession> {
    const { db, clock } = this.deps;
    const now = clock.now();
    const [session] = await db
      .select({
        id: sessions.id,
        userId: sessions.userId,
        lastRefreshedAt: sessions.lastRefreshedAt,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(
        and(
          eq(sessions.tokenHash, hashSessionToken(token)),
          gt(sessions.expiresAt, now),
          isNull(users.deletedAt),
        ),
      );
    if (!session) throw unauthenticated();
    const actor = { userId: session.userId };
    if (now.getTime() - session.lastRefreshedAt.getTime() <= SESSION_REFRESH_INTERVAL_MS) {
      return { actor };
    }
    const extendedUntil = new Date(now.getTime() + SESSION_TTL_MS);
    await db
      .update(sessions)
      .set({ expiresAt: extendedUntil, lastRefreshedAt: now })
      .where(eq(sessions.id, session.id));
    return { actor, extendedUntil };
  }

  /**
   * Ends the session this token belongs to, and no other: the person's other devices stay signed
   * in. An unknown or already ended token is fine, so signing out twice does no harm.
   */
  async signOut(token: string): Promise<void> {
    await this.deps.db.delete(sessions).where(eq(sessions.tokenHash, hashSessionToken(token)));
  }

  /**
   * Deletes every expired session; returns how many. Idempotent, registered as a daily job.
   * Expired sessions are already refused, so this only keeps the table small.
   */
  async sweepExpiredSessions(): Promise<number> {
    const swept = await this.deps.db
      .delete(sessions)
      .where(lte(sessions.expiresAt, this.deps.clock.now()))
      .returning({ id: sessions.id });
    return swept.length;
  }

  /** The signed-in person's own profile. */
  async getMe(actor: Actor): Promise<User> {
    const [row] = await this.deps.db
      .select()
      .from(users)
      .where(and(eq(users.id, actor.userId), isNull(users.deletedAt)));
    if (!row) throw unauthenticated();
    return toUser(row);
  }

  /**
   * What deleting the live account with this email would remove, for the operator to confirm;
   * `NotFound` for an unknown or already deleted email.
   */
  async summariseAccount(email: string): Promise<AccountSummary> {
    const { db, accountHooks } = this.deps;
    const [row] = await db.select().from(users).where(liveWithEmail(email));
    if (!row) throw accountNotFound();
    const user = toUser(row);
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      sessionCount: await db.$count(sessions, eq(sessions.userId, user.id)),
      lines: await accountHooks.summariseAccount(user.id),
    };
  }

  /**
   * Deletes the live account with this email, in one transaction: the account hooks remove what
   * the person owns, all their sessions end, and the user row becomes a tombstone (ADR-0003
   * amendment). Their next sign-in is a first sign-in through the admission gate. A failing hook
   * rolls everything back. `NotFound` for an unknown or already deleted email.
   */
  async deleteAccount(email: string): Promise<void> {
    const { db, accountHooks, clock } = this.deps;
    await db.transaction(async (tx) => {
      // Locked so a concurrent sign-in can't refresh the profile between the check and the update.
      const [user] = await tx
        .select({ id: users.id })
        .from(users)
        .where(liveWithEmail(email))
        .for('update');
      if (!user) throw accountNotFound();
      await accountHooks.deleteAccountData(user.id, tx);
      await tx.delete(sessions).where(eq(sessions.userId, user.id));
      await tx.update(users).set(tombstone(clock.now())).where(eq(users.id, user.id));
    });
  }

  private async createSession(user: User): Promise<SignedIn['session']> {
    const now = this.deps.clock.now();
    const token = newSessionToken();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
    await this.deps.db.insert(sessions).values({
      userId: user.id,
      tokenHash: hashSessionToken(token),
      createdAt: now,
      expiresAt,
      lastRefreshedAt: now,
    });
    return { token, expiresAt };
  }

  /** Deletes the attempt as it reads it, so a state is honoured at most once. */
  private async consumeAttempt(state: string | null) {
    if (!state) throw unauthenticated();
    const [attempt] = await this.deps.db
      .delete(signInAttempts)
      .where(eq(signInAttempts.state, state))
      .returning();
    if (!attempt || attempt.expiresAt < this.deps.clock.now()) throw unauthenticated();
    return attempt;
  }

  /** The code exchange with ID token verification: issuer, audience, signature, PKCE, nonce. */
  private async exchangeCode(
    attempt: typeof signInAttempts.$inferSelect,
    callbackParams: URLSearchParams,
  ): Promise<client.IDToken> {
    const { google } = this.deps;
    // Built from the registered redirect URI, not the request: behind a proxy the API sees another
    // host, and Google compares the redirect URI exactly.
    const callbackUrl = new URL(google.redirectUri);
    callbackUrl.search = callbackParams.toString();
    try {
      const tokens = await client.authorizationCodeGrant(
        await google.configuration(),
        callbackUrl,
        {
          pkceCodeVerifier: attempt.pkceCodeVerifier,
          expectedState: attempt.state,
          expectedNonce: attempt.nonce,
          idTokenExpected: true,
        },
      );
      const claims = tokens.claims();
      if (!claims) throw unauthenticated();
      return claims;
    } catch (error) {
      if (SIGN_IN_PROTOCOL_ERRORS.some((type) => error instanceof type)) throw unauthenticated();
      // Anything else, such as Google being unreachable, is the API's failure, not the person's.
      throw error;
    }
  }

  private async findBySub(sub: string): Promise<User | undefined> {
    const [row] = await this.deps.db
      .select()
      .from(users)
      .where(and(eq(users.googleSub, sub), isNull(users.deletedAt)));
    return row && toUser(row);
  }

  /**
   * Brings a returning person's profile up to date with Google: name and avatar always, and the
   * email unless another account already holds it. Then the old email stays, the sign-in goes on,
   * and the operator gets a warning, so a rare collision never locks anyone out.
   */
  private async refresh(user: User, claims: client.IDToken, googleEmail: string): Promise<User> {
    const email = googleEmail.toLowerCase();
    const emailTaken = email !== user.email && (await this.isEmailTaken(email));
    if (emailTaken) {
      this.deps.logger.warn(
        `User ${user.id} kept their old email: their new Google email belongs to another account`,
      );
    }
    const [row] = await this.deps.db
      .update(users)
      .set({ ...googleProfile(claims), email: emailTaken ? user.email : email })
      .where(eq(users.id, user.id))
      .returning();
    return toUser(row);
  }

  private async isEmailTaken(email: string): Promise<boolean> {
    const [holder] = await this.deps.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.email, email), isNull(users.deletedAt)));
    return holder !== undefined;
  }

  /**
   * The admission gate for someone Shelvio doesn't know yet: the allowlist or an Invitation,
   * otherwise `auth.inviteOnly` and no account.
   */
  private async admit(claims: client.IDToken, googleEmail: string): Promise<User> {
    const email = googleEmail.toLowerCase();
    const admitted = this.allowlist.has(email) || (await this.deps.accountHooks.isInvited(email));
    if (!admitted) throw new Forbidden('auth.inviteOnly');
    const [row] = await this.deps.db
      .insert(users)
      .values({
        googleSub: claims.sub,
        email,
        ...googleProfile(claims),
      })
      .returning();
    return toUser(row);
  }
}
