import { parseArgs } from 'node:util';
import { NestFactory } from '@nestjs/core';
import { ConfigError, parseConfig } from '@shelvio/api/config';
import { NotFound } from '@shelvio/api/errors';
import { type AccountSummary, Identity } from '@shelvio/api/identity/domain';
import { AppModule } from '../app/app.module';

/** Where an operator command talks to the person running it. */
export interface OperatorConsole {
  print(line: string): void;
  /** Asks a question and resolves with the answer; an empty answer when input has ended. */
  ask(question: string): Promise<string>;
}

/** How a `delete-account` run ended. */
export type DeleteAccountOutcome = 'deleted' | 'aborted' | 'notFound' | 'usage' | 'misconfigured';

/** Only a successful deletion exits with 0, so a script never mistakes a refusal for one. */
export const EXIT_CODES: Readonly<Record<DeleteAccountOutcome, number>> = {
  deleted: 0,
  aborted: 1,
  notFound: 1,
  misconfigured: 1,
  usage: 2,
};

export const USAGE = 'Usage: delete-account --email=<email>';

/** The one answer that confirms; anything else aborts. */
const isConfirmed = (answer: string) => answer.trim().toLowerCase() === 'yes';

/** The email given as `--email=<email>`, or `undefined` for anything else. */
export function parseEmail(argv: readonly string[]): string | undefined {
  try {
    const { values } = parseArgs({
      args: [...argv],
      options: { email: { type: 'string' } },
      strict: true,
    });
    return values.email?.trim() || undefined;
  } catch {
    return undefined;
  }
}

/** What the operator reads before confirming. */
export const formatSummary = (summary: AccountSummary): string[] => [
  `Id:       ${summary.id}`,
  `Name:     ${summary.name ?? '(none)'}`,
  `Email:    ${summary.email}`,
  `Sessions: ${summary.sessionCount}`,
  ...summary.lines,
];

/**
 * Summarises the account with this email, asks the operator to confirm, and deletes it only on
 * "yes".
 */
export async function confirmAndDeleteAccount(
  email: string,
  identity: Pick<Identity, 'summariseAccount' | 'deleteAccount'>,
  console: OperatorConsole,
): Promise<DeleteAccountOutcome> {
  let summary: AccountSummary;
  try {
    summary = await identity.summariseAccount(email);
  } catch (error) {
    if (!(error instanceof NotFound)) throw error;
    console.print(`No account with email ${email} (unknown or already deleted).`);
    return 'notFound';
  }
  console.print('This account will be deleted:');
  for (const line of formatSummary(summary)) console.print(`  ${line}`);
  const answer = await console.ask(
    'Its data goes, its sessions end and it cannot be undone. Type "yes" to delete: ',
  );
  if (!isConfirmed(answer)) {
    console.print('Aborted; nothing was deleted.');
    return 'aborted';
  }
  await identity.deleteAccount(email);
  console.print(`Deleted account ${summary.id}.`);
  return 'deleted';
}

/**
 * The `delete-account` command: validates the arguments and configuration, boots the API's
 * application context without HTTP or daily jobs (so the account hooks are the ones the API runs
 * with), and runs {@link confirmAndDeleteAccount}. Never applies migrations: it expects a migrated
 * database.
 */
export async function deleteAccountCommand(
  argv: readonly string[],
  env: NodeJS.ProcessEnv,
  console: OperatorConsole,
): Promise<DeleteAccountOutcome> {
  const email = parseEmail(argv);
  if (!email) {
    console.print(USAGE);
    return 'usage';
  }
  let config;
  try {
    config = parseConfig(env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    console.print(error.message);
    return 'misconfigured';
  }
  const app = await NestFactory.createApplicationContext(
    AppModule.register(config, { dailyJobs: false }),
    {
      logger: ['error', 'warn'],
    },
  );
  try {
    return await confirmAndDeleteAccount(email, app.get(Identity), console);
  } finally {
    await app.close();
  }
}
