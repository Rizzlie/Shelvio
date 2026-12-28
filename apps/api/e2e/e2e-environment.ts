/**
 * The guard every e2e-only process (the seed, the fake Google, the e2e API) passes before it does
 * anything: the fake sign-in exists only inside a stack the e2e runner created for one run.
 */

/**
 * The runner names everything it creates after a random 12-byte run id, in hex. Keep this and the
 * database name below in step with `apps/web-e2e/environment/safety.mjs`, which creates them.
 */
const RUN_ID = /^[a-f0-9]{24}$/;

/** What the e2e stack established for this run. */
export interface E2eEnvironment {
  runId: string;
  /** The fake Google's origin on loopback. */
  providerUrl: string;
  /** The origin of the fake sources' covers on loopback. */
  coversUrl: string;
}

export class E2eEnvironmentError extends Error {
  override readonly name = 'E2eEnvironmentError';

  constructor(reason: string) {
    super(`Refusing to start outside an isolated e2e run: ${reason}`);
  }
}

function parseUrl(value: string | undefined): URL | undefined {
  return value && URL.canParse(value) ? new URL(value) : undefined;
}

/**
 * Throws unless this process runs in test mode under a run id; returns the run id. Enough for the
 * fake Google, which only ever listens on loopback and has no URL yet when it starts.
 */
export function assertE2eRun(env: Record<string, string | undefined>): string {
  if (env['NODE_ENV'] !== 'test') throw new E2eEnvironmentError('NODE_ENV must be test');
  const runId = env['SHELVIO_E2E_RUN_ID'] ?? '';
  if (!RUN_ID.test(runId)) throw new E2eEnvironmentError('SHELVIO_E2E_RUN_ID is not a run id');
  return runId;
}

/** The origin in the variable `name`, which must be plain HTTP on 127.0.0.1. */
function loopbackOrigin(
  env: Record<string, string | undefined>,
  name: string,
  what: string,
): string {
  const url = parseUrl(env[name]);
  if (!url || url.protocol !== 'http:' || url.hostname !== '127.0.0.1') {
    throw new E2eEnvironmentError(`${name} must be ${what} on 127.0.0.1`);
  }
  return url.origin;
}

/**
 * Throws unless this process runs in test mode, against this run's own database on 127.0.0.1
 * (`shelvio_e2e_<runId>`), with MinIO, the fake provider and the cover server on 127.0.0.1.
 * Messages never contain the offending values, because the database URL carries a password.
 */
export function assertE2eEnvironment(env: Record<string, string | undefined>): E2eEnvironment {
  const runId = assertE2eRun(env);

  const database = parseUrl(env['DATABASE_URL']);
  if (
    !database ||
    !['postgres:', 'postgresql:'].includes(database.protocol) ||
    database.hostname !== '127.0.0.1' ||
    database.pathname !== `/shelvio_e2e_${runId}`
  ) {
    throw new E2eEnvironmentError(
      `DATABASE_URL must be this run's database, 127.0.0.1/shelvio_e2e_<run id>`,
    );
  }

  loopbackOrigin(env, 'S3_ENDPOINT', "this run's MinIO");
  return {
    runId,
    providerUrl: loopbackOrigin(env, 'SHELVIO_E2E_PROVIDER_URL', 'the fake provider'),
    coversUrl: loopbackOrigin(env, 'SHELVIO_E2E_COVERS_URL', "this run's cover server"),
  };
}
