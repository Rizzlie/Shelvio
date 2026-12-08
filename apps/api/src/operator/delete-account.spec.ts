import { jobRuns, sessions, users } from '@shelvio/api/db';
import { useTestDatabase } from '@shelvio/api/db/testing';
import { eq } from 'drizzle-orm';
import {
  deleteAccountCommand,
  EXIT_CODES,
  type OperatorConsole,
  parseEmail,
  USAGE,
} from './delete-account.command';

/** An operator who answers each question with the next of `answers` and keeps what was said. */
class ScriptedOperator implements OperatorConsole {
  readonly printed: string[] = [];
  readonly questions: string[] = [];
  constructor(private readonly answers: string[] = []) {}
  print(line: string): void {
    this.printed.push(line);
  }
  async ask(question: string): Promise<string> {
    this.questions.push(question);
    return this.answers.shift() ?? '';
  }
}

describe('the delete-account command', () => {
  const database = useTestDatabase();

  /** The environment the command reads its configuration from, pointed at the test database. */
  const env = (): NodeJS.ProcessEnv => ({
    NODE_ENV: 'test',
    API_PORT: '3000',
    DATABASE_URL: database.url,
    APP_ORIGIN: 'http://localhost:4200',
    GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'test-client-secret',
    GOOGLE_REDIRECT_URI: 'http://localhost:4200/api/auth/google/callback',
    SIGNUP_ALLOWLIST: '',
    LOG_LEVEL: 'silent',
    S3_ENDPOINT: 'http://127.0.0.1:1',
    S3_REGION: 'us-east-1',
    S3_ACCESS_KEY_ID: 'test',
    S3_SECRET_ACCESS_KEY: 'test-secret',
    S3_BUCKET: 'shelvio-test',
    IMAGE_BASE_URL: 'https://img.example.test',
  });

  async function signedUpUser(name: string) {
    const [user] = await database.db
      .insert(users)
      .values({ googleSub: `sub-${name}`, email: `${name}@example.test`, name: `${name} Testowa` })
      .returning();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60_000);
    await database.db.insert(sessions).values(
      ['laptop', 'phone'].map((device) => ({
        userId: user.id,
        tokenHash: `${name}-${device}`,
        expiresAt,
        lastRefreshedAt: now,
      })),
    );
    return user;
  }

  const storedUser = async (id: string) => {
    const [row] = await database.db.select().from(users).where(eq(users.id, id));
    return row;
  };

  const sessionCount = (userId: string) =>
    database.db.$count(sessions, eq(sessions.userId, userId));

  it('prints the summary, asks for confirmation, and on "yes" leaves a tombstone without sessions', async () => {
    const user = await signedUpUser('ala');
    const operator = new ScriptedOperator([' YES ']);

    const outcome = await deleteAccountCommand(['--email=Ala@example.test'], env(), operator);

    expect(outcome).toBe('deleted');
    expect(EXIT_CODES[outcome]).toBe(0);
    expect(operator.printed).toEqual([
      'This account will be deleted:',
      `  Id:       ${user.id}`,
      '  Name:     ala Testowa',
      '  Email:    ala@example.test',
      '  Sessions: 2',
      `Deleted account ${user.id}.`,
    ]);
    expect(operator.questions).toEqual([expect.stringContaining('Type "yes" to delete')]);
    expect(await storedUser(user.id)).toMatchObject({
      email: null,
      googleSub: null,
      name: null,
      deletedAt: expect.any(Date),
    });
    expect(await sessionCount(user.id)).toBe(0);
  });

  it.each(['', 'no', 'y', 'yes please'])('aborts on %j and deletes nothing', async (answer) => {
    const user = await signedUpUser(`bea${answer.replaceAll(' ', '')}`);
    const operator = new ScriptedOperator([answer]);

    const outcome = await deleteAccountCommand([`--email=${user.email}`], env(), operator);

    expect(outcome).toBe('aborted');
    expect(EXIT_CODES[outcome]).not.toBe(0);
    expect(operator.printed.at(-1)).toBe('Aborted; nothing was deleted.');
    expect(await storedUser(user.id)).toMatchObject({ email: user.email, deletedAt: null });
    expect(await sessionCount(user.id)).toBe(2);
  });

  it('boots without starting the daily jobs', async () => {
    await deleteAccountCommand(['--email=nobody@example.test'], env(), new ScriptedOperator());

    expect(await database.db.select().from(jobRuns)).toEqual([]);
  });

  it('reports an unknown or already deleted email without asking', async () => {
    const user = await signedUpUser('cela');
    await deleteAccountCommand(['--email=cela@example.test'], env(), new ScriptedOperator(['yes']));

    for (const email of ['nobody@example.test', 'cela@example.test']) {
      const operator = new ScriptedOperator(['yes']);
      const outcome = await deleteAccountCommand([`--email=${email}`], env(), operator);

      expect(outcome).toBe('notFound');
      expect(EXIT_CODES[outcome]).not.toBe(0);
      expect(operator.questions).toEqual([]);
      expect(operator.printed).toEqual([
        `No account with email ${email} (unknown or already deleted).`,
      ]);
    }
    expect(await storedUser(user.id)).toMatchObject({ deletedAt: expect.any(Date) });
  });

  it('prints the usage for missing or unexpected arguments', async () => {
    for (const argv of [[], ['--email='], ['--email'], ['ala@example.test'], ['--mail=a@b.c']]) {
      const operator = new ScriptedOperator();

      expect(await deleteAccountCommand(argv, env(), operator)).toBe('usage');
      expect(operator.printed).toEqual([USAGE]);
    }
  });

  it('names the missing configuration instead of booting', async () => {
    const operator = new ScriptedOperator();
    const incomplete = { ...env(), DATABASE_URL: undefined };

    expect(await deleteAccountCommand(['--email=ala@example.test'], incomplete, operator)).toBe(
      'misconfigured',
    );
    expect(operator.printed.join('\n')).toContain('DATABASE_URL');
  });
});

describe('parseEmail', () => {
  it.each([
    [['--email=ala@example.test'], 'ala@example.test'],
    [['--email', 'ala@example.test'], 'ala@example.test'],
    [['--email=  ala@example.test '], 'ala@example.test'],
    [['--email=   '], undefined],
    [['--email=a@b.c', '--force'], undefined],
  ])('reads %j as %j', (argv, email) => {
    expect(parseEmail(argv)).toBe(email);
  });
});
