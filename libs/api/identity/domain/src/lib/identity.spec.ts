import { createHash, randomBytes } from 'node:crypto';
import { FakeClock } from '@shelvio/api/clock/testing';
import { jobRuns, sessions, users } from '@shelvio/api/db';
import { useTestDatabase } from '@shelvio/api/db/testing';
import { Forbidden, NotFound, Unauthenticated } from '@shelvio/api/errors';
import {
  type FakeOidcAccount,
  type FakeOidcProvider,
  startFakeOidcProvider,
} from '@shelvio/api/testing/fake-oidc';
import { eq, inArray } from 'drizzle-orm';
import * as client from 'openid-client';
import type { AccountHooks, Transaction } from './account-hooks';
import type { Clock } from './clock';
import type { GoogleOidc } from './google-oidc';
import { Identity, type IdentityLogger } from './identity';
import type { User } from './user';

const clientId = 'shelvio-test.apps.googleusercontent.com';
const clientSecret = 'shelvio-test-secret';
const redirectUri = 'http://127.0.0.1:4200/api/auth/google/callback';

const account = (name: string, overrides: Partial<FakeOidcAccount> = {}): FakeOidcAccount => ({
  sub: `sub-${name}`,
  email: `${name}@example.test`,
  emailVerified: true,
  name: `${name[0].toUpperCase()}${name.slice(1)} Testowa`,
  picture: `https://example.test/avatars/${name}.png`,
  ...overrides,
});

/** On the allowlist, but Google spells the email with capitals. */
const ala = account('ala', { email: 'Ala@Example.TEST' });
const bea = account('bea');
const cela = account('cela');
const dora = account('dora');
const ewa = account('ewa');
const fela = account('fela');
const outsider = account('outsider');
const unverified = account('unverified', { emailVerified: false });
const invited = account('invited', { email: 'Invited@example.test' });
/** Returning people whose Google profile changes between sign-ins. */
const gosia = account('gosia');
const hela = account('hela');
const ida = account('ida');
const jola = account('jola');
const kasia = account('kasia');
/** People whose accounts the operator deletes. */
const lena = account('lena', { email: 'Lena@Example.TEST' });
const mira = account('mira');
const nina = account('nina');
const ola = account('ola');
const pola = account('pola');
/** Invited rather than on the allowlist. */
const rita = account('rita');

const ALLOWLIST = [
  'ala@example.test',
  'bea@example.test',
  'cela@example.test',
  'dora@example.test',
  'ewa@example.test',
  'fela@example.test',
  'unverified@example.test',
  'gosia@example.test',
  'hela@example.test',
  'ida@example.test',
  'jola@example.test',
  'kasia@example.test',
  'lena@example.test',
  'mira@example.test',
  'nina@example.test',
  'ola@example.test',
  'pola@example.test',
];

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Account hooks that record what Identity told them and invite whom the test says. */
class RecordingHooks implements AccountHooks {
  readonly signedIn: User[] = [];
  readonly invitationChecks: string[] = [];
  constructor(private readonly invitedEmails: readonly string[] = []) {}
  async isInvited(email: string): Promise<boolean> {
    this.invitationChecks.push(email);
    return this.invitedEmails.includes(email);
  }
  async afterSignIn(user: User): Promise<void> {
    this.signedIn.push(user);
  }
  async summariseAccount(): Promise<string[]> {
    return [];
  }
  async deleteAccountData(): Promise<void> {
    // nothing to delete
  }
}

/** Account hooks with summary lines, whose data deletion does what the test says. */
class DeletionHooks extends RecordingHooks {
  readonly deletedUserIds: string[] = [];
  constructor(
    private readonly options: {
      lines?: string[];
      deleteAccountData?: (userId: string, tx: Transaction) => Promise<void>;
    } = {},
  ) {
    super();
  }
  override async summariseAccount(): Promise<string[]> {
    return this.options.lines ?? [];
  }
  override async deleteAccountData(userId: string, tx: Transaction): Promise<void> {
    this.deletedUserIds.push(userId);
    await this.options.deleteAccountData?.(userId, tx);
  }
}

/** Keeps what Identity warns about, as the operator would read it in the logs. */
class RecordingLogger implements IdentityLogger {
  readonly warnings: string[] = [];
  warn(message: string): void {
    this.warnings.push(message);
  }
}

describe('signing in with Google', () => {
  const database = useTestDatabase();
  let provider: FakeOidcProvider;
  let google: GoogleOidc;

  beforeAll(async () => {
    provider = await startFakeOidcProvider({
      clientId,
      clientSecret,
      redirectUri,
      accounts: [
        ala,
        bea,
        cela,
        dora,
        ewa,
        fela,
        outsider,
        unverified,
        invited,
        gosia,
        hela,
        ida,
        jola,
        kasia,
        lena,
        mira,
        nina,
        ola,
        pola,
        rita,
      ],
    });
    google = {
      redirectUri,
      // The fake's issuer is Google's while it serves on loopback, so discovery would refuse it.
      async configuration() {
        const configuration = new client.Configuration(provider.metadata, clientId, clientSecret);
        client.allowInsecureRequests(configuration);
        return configuration;
      },
    };
  });

  afterAll(async () => {
    await provider?.stop();
  });

  function identity(
    options: {
      hooks?: AccountHooks;
      clock?: Clock;
      allowlist?: readonly string[];
      logger?: IdentityLogger;
    } = {},
  ) {
    return new Identity({
      db: database.db,
      google,
      signupAllowlist: options.allowlist ?? ALLOWLIST,
      accountHooks: options.hooks ?? new RecordingHooks(),
      clock: options.clock ?? new FakeClock(),
      logger: options.logger ?? new RecordingLogger(),
    });
  }

  /** What the browser does between the two operations: Google's account picker. */
  async function callbackFor(authorizationUrl: URL, who: FakeOidcAccount) {
    return (await provider.signIn(authorizationUrl, who.sub)).searchParams;
  }

  async function signIn(who: FakeOidcAccount, service = identity(), returnTo?: string) {
    const callback = await callbackFor(await service.beginSignIn({ returnTo }), who);
    return service.completeSignIn(callback);
  }

  const storedUsers = (email: string) =>
    database.db.select().from(users).where(eq(users.email, email));

  /** What the `sessions` table keeps instead of a token. */
  const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

  /** The sessions the table holds for these tokens. */
  const storedSessions = (...tokens: string[]) =>
    database.db
      .select()
      .from(sessions)
      .where(inArray(sessions.tokenHash, tokens.map(tokenHash)));

  describe('beginSignIn', () => {
    it('asks Google for the profile and email with PKCE S256, a state, a nonce and the account picker', async () => {
      const url = await identity().beginSignIn({ returnTo: '/' });

      expect(`${url.origin}${url.pathname}`).toBe(provider.metadata.authorization_endpoint);
      const params = url.searchParams;
      expect({
        client_id: params.get('client_id'),
        redirect_uri: params.get('redirect_uri'),
        response_type: params.get('response_type'),
        scope: params.get('scope'),
        prompt: params.get('prompt'),
        code_challenge_method: params.get('code_challenge_method'),
      }).toEqual({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        prompt: 'select_account',
        code_challenge_method: 'S256',
      });
      expect(params.get('code_challenge')).toMatch(/^[\w-]{43}$/);
      expect(params.get('state')).toBeTruthy();
      expect(params.get('nonce')).toBeTruthy();
    });

    it('starts every attempt with its own state and nonce', async () => {
      const service = identity();
      const [first, second] = await Promise.all([service.beginSignIn({}), service.beginSignIn({})]);

      expect(first.searchParams.get('state')).not.toBe(second.searchParams.get('state'));
      expect(first.searchParams.get('nonce')).not.toBe(second.searchParams.get('nonce'));
    });

    it.each([
      ['/kolekcje/42?polka=3#okladka', '/kolekcje/42?polka=3#okladka'],
      ['/', '/'],
      [undefined, '/'],
      ['', '/'],
      ['//evil.example/phish', '/'],
      ['/\\evil.example/phish', '/'],
      ['https://evil.example/phish', '/'],
      ['kolekcje/42', '/'],
      // Browsers drop tabs and newlines from URLs, which would turn these into `//evil.example`.
      ['/\t/evil.example', '/'],
      ['/\n/evil.example', '/'],
    ])('keeps returnTo %j as %j', async (returnTo, expected) => {
      expect((await signIn(ala, identity(), returnTo)).returnTo).toBe(expected);
    });
  });

  describe('admission', () => {
    it('creates an account for an email on the allowlist, compared case-insensitively', async () => {
      const { user } = await signIn(ala);

      expect(user).toEqual({
        id: expect.any(String),
        email: 'ala@example.test',
        name: ala.name,
        avatarUrl: ala.picture,
      });
      expect(await storedUsers('ala@example.test')).toEqual([
        expect.objectContaining({ id: user.id, googleSub: ala.sub, email: 'ala@example.test' }),
      ]);
    });

    it('refuses an email that is neither on the allowlist nor invited, and stores nothing', async () => {
      const hooks = new RecordingHooks();

      const refusal = signIn(outsider, identity({ hooks }));

      await expect(refusal).rejects.toBeInstanceOf(Forbidden);
      await expect(refusal).rejects.toMatchObject({ code: 'auth.inviteOnly' });
      expect(await storedUsers('outsider@example.test')).toEqual([]);
      expect(hooks.signedIn).toEqual([]);
    });

    it('creates an account for an email the account hooks say is invited', async () => {
      const hooks = new RecordingHooks(['invited@example.test']);

      const { user } = await signIn(invited, identity({ hooks }));

      expect(user.email).toBe('invited@example.test');
      expect(hooks.invitationChecks).toEqual(['invited@example.test']);
      expect(await storedUsers('invited@example.test')).toHaveLength(1);
    });

    it('refuses an email Google has not verified, even on the allowlist, and stores nothing', async () => {
      const refusal = signIn(unverified);

      await expect(refusal).rejects.toBeInstanceOf(Forbidden);
      await expect(refusal).rejects.toMatchObject({ code: 'auth.emailNotVerified' });
      expect(await storedUsers('unverified@example.test')).toEqual([]);
    });

    it('recognises a returning person by their Google account', async () => {
      const first = await signIn(bea);
      const second = await signIn(bea);

      expect(second.user.id).toBe(first.user.id);
      expect(await storedUsers('bea@example.test')).toHaveLength(1);
    });
  });

  describe('returning sign-in', () => {
    it('refreshes name, avatar and the lowercased email from Google on every sign-in', async () => {
      const service = identity();
      const first = await signIn(gosia, service);
      const changes = {
        email: 'Malgorzata@Example.TEST',
        name: 'Małgorzata Nowa',
        picture: 'https://example.test/avatars/malgorzata.png',
      };
      provider.updateAccount(gosia.sub, changes);

      const { user, session } = await signIn(gosia, service);

      const refreshed = {
        id: first.user.id,
        email: 'malgorzata@example.test',
        name: changes.name,
        avatarUrl: changes.picture,
      };
      expect(user).toEqual(refreshed);
      const { actor } = await service.resolveSession(session.token);
      expect(await service.getMe(actor)).toEqual(refreshed);
    });

    it('signs in someone no longer on the allowlist, without asking about Invitations', async () => {
      const { user } = await signIn(hela);
      const hooks = new RecordingHooks();

      const again = await signIn(hela, identity({ allowlist: [], hooks }));

      expect(again.user.id).toBe(user.id);
      expect(hooks.invitationChecks).toEqual([]);
    });

    it('keeps the old email when another account holds the new one, and warns without tokens', async () => {
      const holder = await signIn(jola);
      const { user } = await signIn(ida);
      const logger = new RecordingLogger();
      provider.updateAccount(ida.sub, { email: 'JOLA@example.test', name: 'Ida Zmieniona' });

      const again = await signIn(ida, identity({ logger }));

      expect(again.user).toEqual({ ...user, name: 'Ida Zmieniona' });
      expect(await storedUsers('jola@example.test')).toEqual([
        expect.objectContaining({ id: holder.user.id }),
      ]);
      expect(logger.warnings).toEqual([expect.stringContaining(user.id)]);
      for (const token of [again.session.token, holder.session.token]) {
        expect(logger.warnings.join(' ')).not.toContain(token);
      }
    });

    it('tells afterSignIn about the refreshed person', async () => {
      await signIn(kasia);
      provider.updateAccount(kasia.sub, { name: 'Katarzyna Testowa' });
      const hooks = new RecordingHooks();

      const { user } = await signIn(kasia, identity({ hooks }));

      expect(hooks.signedIn).toEqual([user]);
      expect(user.name).toBe('Katarzyna Testowa');
    });
  });

  describe('afterSignIn', () => {
    it('is told about every successful sign-in, first and returning', async () => {
      const hooks = new RecordingHooks();
      const service = identity({ hooks });

      const first = await signIn(cela, service);
      const second = await signIn(cela, service);

      expect(hooks.signedIn).toEqual([first.user, second.user]);
    });
  });

  describe('the callback', () => {
    const rejected = async (attempt: Promise<unknown>) => {
      await expect(attempt).rejects.toBeInstanceOf(Unauthenticated);
      await expect(attempt).rejects.toMatchObject({ code: 'auth.unauthenticated' });
    };

    it('is refused with a state no attempt started', async () => {
      const service = identity();
      const callback = await callbackFor(await service.beginSignIn({}), dora);
      callback.set('state', client.randomState());

      await rejected(service.completeSignIn(callback));
    });

    it('is accepted once: a replayed callback is refused', async () => {
      const service = identity();
      const callback = await callbackFor(await service.beginSignIn({}), dora);
      await service.completeSignIn(callback);

      await rejected(service.completeSignIn(callback));
    });

    it('is refused when the code was issued for another PKCE challenge', async () => {
      const service = identity();
      const url = await service.beginSignIn({});
      const other = await service.beginSignIn({});
      // Same state and nonce, so only the PKCE verifier can fail.
      url.searchParams.set('code_challenge', other.searchParams.get('code_challenge') ?? '');

      await rejected(service.completeSignIn(await callbackFor(url, dora)));
    });

    it('is refused when the ID token carries another nonce', async () => {
      const service = identity();
      const url = await service.beginSignIn({});
      url.searchParams.set('nonce', client.randomNonce());

      await rejected(service.completeSignIn(await callbackFor(url, dora)));
    });

    it('is refused when Google reports an error, such as a cancelled sign-in', async () => {
      const service = identity();
      const url = await service.beginSignIn({});
      const callback = new URLSearchParams({
        error: 'access_denied',
        state: url.searchParams.get('state') ?? '',
      });

      await rejected(service.completeSignIn(callback));
    });

    it('is accepted within ten minutes of beginSignIn and refused after', async () => {
      const clock = new FakeClock();
      const service = identity({ clock });
      const inTime = await callbackFor(await service.beginSignIn({}), ewa);
      const late = await callbackFor(await service.beginSignIn({}), ewa);

      clock.advance(10 * MINUTE);
      await expect(service.completeSignIn(inTime)).resolves.toBeDefined();
      clock.advance(1);
      await rejected(service.completeSignIn(late));
    });
  });

  describe('sessions', () => {
    const unauthenticated = async (attempt: Promise<unknown>) => {
      await expect(attempt).rejects.toBeInstanceOf(Unauthenticated);
      await expect(attempt).rejects.toMatchObject({ code: 'auth.unauthenticated' });
    };

    it('signs the person in: the returned token resolves to them, and getMe shows their profile', async () => {
      const service = identity();
      const { user, session } = await signIn(fela, service);

      const { actor } = await service.resolveSession(session.token);

      expect(actor).toEqual({ userId: user.id });
      expect(await service.getMe(actor)).toEqual({
        id: user.id,
        email: 'fela@example.test',
        name: fela.name,
        avatarUrl: fela.picture,
      });
    });

    it('last 30 days from sign-in when not used', async () => {
      const clock = new FakeClock();
      const service = identity({ clock });
      const signedInAt = clock.now().getTime();
      const used = await signIn(fela, service);
      const unused = await signIn(fela, service);

      expect(unused.session.expiresAt).toEqual(new Date(signedInAt + 30 * DAY));
      clock.advance(30 * DAY - 1);
      expect(await service.resolveSession(used.session.token)).toMatchObject({
        actor: { userId: used.user.id },
      });
      clock.advance(1);
      await unauthenticated(service.resolveSession(unused.session.token));
    });

    it('slide forward to 30 days from now when last refreshed more than a day ago', async () => {
      const clock = new FakeClock();
      const service = identity({ clock });
      const { user, session } = await signIn(fela, service);

      clock.advance(DAY + 1);
      const resolved = await service.resolveSession(session.token);

      const extendedUntil = new Date(clock.now().getTime() + 30 * DAY);
      expect(resolved).toEqual({ actor: { userId: user.id }, extendedUntil });
      clock.advance(30 * DAY - 1);
      expect((await service.resolveSession(session.token)).actor).toEqual({ userId: user.id });
    });

    it('expire 30 days after their last refresh', async () => {
      const clock = new FakeClock();
      const service = identity({ clock });
      const { session } = await signIn(fela, service);
      clock.advance(DAY + 1);
      await service.resolveSession(session.token);

      clock.advance(30 * DAY);

      await unauthenticated(service.resolveSession(session.token));
    });

    it('are refreshed at most once a day, and otherwise not written to', async () => {
      const clock = new FakeClock();
      const service = identity({ clock });
      const { session } = await signIn(fela, service);
      const [signedIn] = await storedSessions(session.token);

      clock.advance(DAY);
      expect(await service.resolveSession(session.token)).not.toHaveProperty('extendedUntil');
      expect(await storedSessions(session.token)).toEqual([signedIn]);

      clock.advance(1);
      expect(await service.resolveSession(session.token)).toHaveProperty('extendedUntil');
      clock.advance(DAY);
      expect(await service.resolveSession(session.token)).not.toHaveProperty('extendedUntil');
      clock.advance(1);
      expect(await service.resolveSession(session.token)).toHaveProperty('extendedUntil');
    });

    it('refuse a token no sign-in issued', async () => {
      await unauthenticated(identity().resolveSession(randomBytes(32).toString('base64url')));
      await unauthenticated(identity().resolveSession(''));
    });

    it('refuse a deleted account, even before the session expires', async () => {
      const service = identity();
      const { user, session } = await signIn(fela, service);
      // The tombstone `deleteAccount` leaves behind (spec "Account deletion").
      await database.db
        .update(users)
        .set({ googleSub: null, email: null, name: null, avatarUrl: null, deletedAt: new Date() })
        .where(eq(users.id, user.id));

      await unauthenticated(service.resolveSession(session.token));
    });

    it('are many per person, one per sign-in, each with its own token', async () => {
      const service = identity();
      const laptop = await signIn(bea, service);
      const phone = await signIn(bea, service);

      expect(phone.session.token).not.toBe(laptop.session.token);
      expect((await service.resolveSession(laptop.session.token)).actor).toEqual({
        userId: laptop.user.id,
      });
      expect((await service.resolveSession(phone.session.token)).actor).toEqual({
        userId: laptop.user.id,
      });
    });

    it('store a hash of the token, never the token itself', async () => {
      const { user, session } = await signIn(fela);

      const stored = await database.db.select().from(sessions).where(eq(sessions.userId, user.id));

      expect(stored.length).toBeGreaterThan(0);
      for (const row of stored) expect(Object.values(row)).not.toContain(session.token);
      expect(stored.map((row) => row.tokenHash)).toContain(tokenHash(session.token));
    });
  });

  describe('signOut', () => {
    it('ends only the session it is given: the person stays signed in on other devices', async () => {
      const service = identity();
      const laptop = await signIn(cela, service);
      const phone = await signIn(cela, service);

      await service.signOut(laptop.session.token);

      await expect(service.resolveSession(laptop.session.token)).rejects.toBeInstanceOf(
        Unauthenticated,
      );
      expect((await service.resolveSession(phone.session.token)).actor).toEqual({
        userId: phone.user.id,
      });
    });

    it('accepts a token that is already signed out, or was never issued', async () => {
      const service = identity();
      const { session } = await signIn(cela, service);
      await service.signOut(session.token);

      await expect(service.signOut(session.token)).resolves.toBeUndefined();
      await expect(service.signOut('never-issued')).resolves.toBeUndefined();
    });
  });

  describe('sweepExpiredSessions', () => {
    it('deletes expired sessions and keeps live ones', async () => {
      const clock = new FakeClock();
      const service = identity({ clock });
      const expired = await signIn(dora, service);
      clock.advance(DAY);
      const live = await signIn(dora, service);
      clock.advance(29 * DAY);

      const swept = await service.sweepExpiredSessions();

      expect(swept).toBeGreaterThanOrEqual(1);
      expect(await storedSessions(expired.session.token, live.session.token)).toEqual([
        expect.objectContaining({ tokenHash: tokenHash(live.session.token) }),
      ]);
      expect((await service.resolveSession(live.session.token)).actor).toEqual({
        userId: live.user.id,
      });
    });

    it('is idempotent: a second run finds nothing more to delete', async () => {
      const clock = new FakeClock();
      const service = identity({ clock });
      await signIn(dora, service);
      clock.advance(60 * DAY);
      await service.sweepExpiredSessions();

      expect(await service.sweepExpiredSessions()).toBe(0);
    });
  });
  describe('deleting an account', () => {
    const notFound = async (attempt: Promise<unknown>) => {
      await expect(attempt).rejects.toBeInstanceOf(NotFound);
      await expect(attempt).rejects.toMatchObject({ code: 'common.notFound' });
    };

    const storedUser = async (id: string) => {
      const [row] = await database.db.select().from(users).where(eq(users.id, id));
      return row;
    };

    const jobRunCount = (jobName: string) =>
      database.db.$count(jobRuns, eq(jobRuns.jobName, jobName));

    it('summarises the account by email, compared case-insensitively, with the hooks’ lines', async () => {
      const lines = ['Kolekcja „Książki” (12 pozycji)', 'Kolekcja „Winyle” (3 pozycje, w koszu)'];
      const service = identity({ hooks: new DeletionHooks({ lines }) });
      const { user } = await signIn(lena, service);
      await signIn(lena, service);

      expect(await service.summariseAccount('LENA@example.test')).toEqual({
        id: user.id,
        name: lena.name,
        email: 'lena@example.test',
        sessionCount: 2,
        lines,
      });
    });

    it('turns the user into a tombstone with the same id and ends all their sessions', async () => {
      const clock = new FakeClock();
      const service = identity({ clock });
      const laptop = await signIn(mira, service);
      const phone = await signIn(mira, service);
      const bystander = await signIn(nina, service);
      clock.advance(DAY);

      await service.deleteAccount('Mira@example.test');

      expect(await storedUser(laptop.user.id)).toMatchObject({
        id: laptop.user.id,
        googleSub: null,
        email: null,
        name: null,
        avatarUrl: null,
        deletedAt: clock.now(),
      });
      expect(await database.db.$count(sessions, eq(sessions.userId, laptop.user.id))).toBe(0);
      for (const { session } of [laptop, phone]) {
        await expect(service.resolveSession(session.token)).rejects.toBeInstanceOf(Unauthenticated);
      }
      expect((await service.resolveSession(bystander.session.token)).actor).toEqual({
        userId: bystander.user.id,
      });
      expect(await storedUser(bystander.user.id)).toMatchObject({ deletedAt: null });
    });

    it('lets the account hooks delete the user’s data inside the same transaction', async () => {
      const jobName = 'account-hook-probe';
      let visibleOutsideDuringHook: number | undefined;
      const hooks = new DeletionHooks({
        async deleteAccountData(_userId, tx) {
          await tx.insert(jobRuns).values({ jobName, lastRunAt: new Date() });
          visibleOutsideDuringHook = await jobRunCount(jobName);
        },
      });
      const service = identity({ hooks });
      const { user } = await signIn(ola, service);

      await service.deleteAccount('ola@example.test');

      expect(hooks.deletedUserIds).toEqual([user.id]);
      // Uncommitted while the hook ran, then committed together with the tombstone.
      expect(visibleOutsideDuringHook).toBe(0);
      expect(await jobRunCount(jobName)).toBe(1);
    });

    it('rolls everything back when the account hooks fail', async () => {
      const jobName = 'failed-account-hook';
      const failure = new Error('collections could not be deleted');
      const service = identity({
        hooks: new DeletionHooks({
          async deleteAccountData(_userId, tx) {
            await tx.insert(jobRuns).values({ jobName, lastRunAt: new Date() });
            throw failure;
          },
        }),
      });
      const { user, session } = await signIn(pola, service);
      const before = await storedUser(user.id);

      await expect(service.deleteAccount('pola@example.test')).rejects.toBe(failure);

      expect(await storedUser(user.id)).toEqual(before);
      expect((await service.resolveSession(session.token)).actor).toEqual({ userId: user.id });
      expect(await jobRunCount(jobName)).toBe(0);
    });

    it('refuses an unknown email with NotFound', async () => {
      const hooks = new DeletionHooks();
      const service = identity({ hooks });

      await notFound(service.summariseAccount('nobody@example.test'));
      await notFound(service.deleteAccount('nobody@example.test'));
      expect(hooks.deletedUserIds).toEqual([]);
    });

    it('refuses an already deleted email with NotFound, and keeps several tombstones', async () => {
      const service = identity();
      const { user } = await signIn(nina, service);
      const earlier = await database.db
        .insert(users)
        .values({ deletedAt: new Date('2026-11-01T00:00:00Z') })
        .returning();

      await service.deleteAccount('nina@example.test');

      await notFound(service.summariseAccount('nina@example.test'));
      await notFound(service.deleteAccount('nina@example.test'));
      for (const id of [earlier[0].id, user.id]) {
        expect(await storedUser(id)).toMatchObject({ email: null, deletedAt: expect.any(Date) });
      }
    });

    it('makes the next sign-in with the same Google account a first sign-in through the gate', async () => {
      // Invited, not on the allowlist, so only the gate can let them back in.
      const email = 'rita@example.test';
      const first = await signIn(rita, identity({ hooks: new RecordingHooks([email]) }));
      await identity().deleteAccount(email);

      await expect(signIn(rita, identity({ allowlist: [] }))).rejects.toMatchObject({
        code: 'auth.inviteOnly',
      });

      const hooks = new RecordingHooks([email]);
      const again = await signIn(rita, identity({ allowlist: [], hooks }));

      expect(hooks.invitationChecks).toEqual([email]);
      expect(again.user.id).not.toBe(first.user.id);
      expect(again.user).toMatchObject({ email, name: rita.name, avatarUrl: rita.picture });
      expect(await storedUsers(email)).toEqual([
        expect.objectContaining({ id: again.user.id, googleSub: rita.sub, deletedAt: null }),
      ]);
      expect(await storedUser(first.user.id)).toMatchObject({ googleSub: null, email: null });
    });
  });
});
