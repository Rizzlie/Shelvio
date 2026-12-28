import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { mkdir, open, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createCovers } from './covers.mjs';
import { createFrontend } from './frontend.mjs';
import { close, listen, poll, run, start, stop, waitForReadyFile, waitForUrl } from './process.mjs';
import {
  assertOwnedContainer,
  containerName,
  databaseName,
  ROLE_LABEL,
  RUN_LABEL,
} from './safety.mjs';

export const workspace = resolve(import.meta.dirname, '../../..');
const API_BUNDLE = resolve(workspace, 'dist/apps/api-e2e');
const WEB_BUNDLE = resolve(workspace, 'dist/apps/web/browser');

/** Pipes stdout back to the runner (for `docker inspect` and container ids), shows stderr. */
const READ_STDOUT = { stdio: ['ignore', 'pipe', 'inherit'] };

/**
 * The machine variables the processes need: paths, temp dirs, Docker, the Playwright browser
 * cache, CI. Nothing else passes, so the developer's `.env`, which Nx loads into the target,
 * never reaches the stack: every application value is generated per run.
 */
const SYSTEM_VARIABLES = new Set([
  'PATH',
  'PATHEXT',
  'SYSTEMROOT',
  'WINDIR',
  'COMSPEC',
  'TEMP',
  'TMP',
  'HOME',
  'USERPROFILE',
  'APPDATA',
  'LOCALAPPDATA',
  'PROGRAMDATA',
  'PROGRAMFILES',
  'PROGRAMFILES(X86)',
  'CI',
  'DOCKER_HOST',
  'DOCKER_CONTEXT',
  'DOCKER_CONFIG',
  'PLAYWRIGHT_BROWSERS_PATH',
]);

export function systemEnvironment() {
  // Windows spells variable names in any case (`Path`, `SystemRoot`).
  return Object.fromEntries(
    Object.entries(process.env).filter(([key]) => SYSTEM_VARIABLES.has(key.toUpperCase())),
  );
}

/**
 * This run's containers, same images as `compose.yaml`. Each keeps its data on tmpfs and publishes
 * one port on 127.0.0.1 only. `secret` is passed by name, so it never shows in the process list.
 */
const CONTAINERS = {
  postgres: (runId) => ({
    image: 'postgres:17-alpine',
    port: 5432,
    tmpfs: '/var/lib/postgresql/data',
    env: { POSTGRES_USER: 'shelvio_e2e', POSTGRES_DB: databaseName(runId) },
    secret: 'POSTGRES_PASSWORD',
    command: [],
  }),
  minio: () => ({
    image:
      'chainguard/minio:latest@sha256:e9cf6b99c226e9539ed0f14b6f00e37b07da153c7ba1f4f8709c807574b471ec',
    port: 9000,
    tmpfs: '/data',
    env: { MINIO_ROOT_USER: 'shelvio-e2e' },
    secret: 'MINIO_ROOT_PASSWORD',
    command: ['server', '/data'],
  }),
};

const generateSecret = () => randomBytes(24).toString('hex');

/**
 * Creates one isolated Shelvio stack under a random run id: Postgres and MinIO containers, the
 * fake Google, the fake sources' covers, the e2e API (which migrates and seeds first) and the
 * built web app on one origin. On any failure it cleans up what it created and rethrows. Call `cleanup()` when done.
 */
export async function startStack() {
  const runId = randomBytes(12).toString('hex');
  const directory = resolve(workspace, 'dist/.playwright/environment', runId);
  await mkdir(directory, { recursive: true });

  // What this run owns so far; cleanup releases whatever is set.
  const owned = {
    processes: [],
    logs: [],
    frontend: undefined,
    reservation: undefined,
    covers: undefined,
  };
  const cidFile = (role) => resolve(directory, `${role}.cid`);

  /** `docker inspect` for this run's `role` container, refusing anything this run doesn't own. */
  async function inspectOwned(role, id) {
    if (!/^[a-f0-9]{64}$/.test(id)) throw new Error(`Invalid ${role} container id`);
    const [details] = JSON.parse(await run('docker', ['inspect', id], READ_STDOUT));
    assertOwnedContainer(details, runId, role);
    return details;
  }

  /** Removes this run's `role` container, if it was ever created; the cid file is the record. */
  async function removeContainer(role) {
    let id;
    try {
      id = (await readFile(cidFile(role), 'utf8')).trim();
    } catch (error) {
      if (error.code === 'ENOENT') return;
      throw error;
    }
    await inspectOwned(role, id);
    await run('docker', ['rm', '--force', '--volumes', id], READ_STDOUT);
  }

  let cleaning;
  const cleanup = () =>
    (cleaning ??= (async () => {
      const failures = [];
      // Every step runs even when an earlier one fails.
      for (const step of [
        () => close(owned.frontend),
        ...owned.processes.toReversed().map((child) => () => stop(child)),
        () => close(owned.reservation),
        () => close(owned.covers),
        ...Object.keys(CONTAINERS).map((role) => () => removeContainer(role)),
        ...owned.logs.map((log) => () => log.close()),
      ]) {
        try {
          await step();
        } catch (error) {
          failures.push(error);
        }
      }
      await writeFile(
        resolve(directory, 'cleanup.json'),
        JSON.stringify({ runId, completed: failures.length === 0 }),
      );
      if (failures.length)
        throw new AggregateError(failures, `E2E run ${runId}: cleanup incomplete`);
    })());

  /** Creates and starts this run's `role` container; returns its id and published URL. */
  async function startContainer(role, secretValue) {
    const { image, port, tmpfs, env, secret, command } = CONTAINERS[role](runId);
    await run(
      'docker',
      [
        'create',
        ...['--cidfile', cidFile(role), '--name', containerName(runId, role)],
        ...['--label', `${RUN_LABEL}=${runId}`, '--label', `${ROLE_LABEL}=${role}`],
        ...['--publish', `127.0.0.1::${port}`, '--tmpfs', tmpfs],
        ...Object.entries(env).flatMap(([name, value]) => ['--env', `${name}=${value}`]),
        ...['--env', secret],
        image,
        ...command,
      ],
      // Creating may pull the image first.
      {
        ...READ_STDOUT,
        env: { ...systemEnvironment(), [secret]: secretValue },
        timeout: 300_000,
      },
    );
    const id = (await readFile(cidFile(role), 'utf8')).trim();
    await run('docker', ['start', id], READ_STDOUT);
    const details = await inspectOwned(role, id);
    const hostPort = details.NetworkSettings.Ports[`${port}/tcp`][0].HostPort;
    return { id, url: `http://127.0.0.1:${hostPort}` };
  }

  /** Starts one entry of the e2e API bundle, logging to the run directory; resolves with its URL. */
  async function startBundle(entry, env) {
    const logPath = resolve(directory, `${entry}.log`);
    const log = await open(logPath, 'w');
    owned.logs.push(log);
    const readyFile = resolve(directory, `${entry}.ready.json`);
    const child = start(process.execPath, [resolve(API_BUNDLE, `${entry}.js`)], {
      cwd: directory,
      env: { ...env, SHELVIO_E2E_READY_FILE: readyFile },
      stdio: ['ignore', log.fd, log.fd],
    });
    owned.processes.push(child);
    const label = `${entry} (log: ${logPath})`;
    const url = await waitForReadyFile(label, readyFile, runId, { child });
    return { child, url, label };
  }

  try {
    const postgresPassword = generateSecret();
    const postgres = await startContainer('postgres', postgresPassword);
    // Readiness is checked inside the exact container this run created.
    await poll('Postgres', () =>
      run('docker', ['exec', postgres.id, 'pg_isready', '-U', 'shelvio_e2e'], {
        stdio: 'ignore',
      }).then(() => true),
    );

    const minioPassword = generateSecret();
    const minio = await startContainer('minio', minioPassword);
    await waitForUrl('MinIO', `${minio.url}/minio/health/live`);

    // Hold the web app's port until its server binds: the redirect URI and APP_ORIGIN need it now.
    owned.reservation = createServer();
    const baseUrl = await listen(owned.reservation);

    // The password is hex, so it needs no escaping in the URL.
    const databaseUrl = `postgresql://shelvio_e2e:${postgresPassword}@${new URL(postgres.url).host}/${databaseName(runId)}`;

    const env = {
      ...systemEnvironment(),
      NODE_ENV: 'test',
      SHELVIO_E2E_RUN_ID: runId,
      DATABASE_URL: databaseUrl,
      APP_ORIGIN: baseUrl,
      GOOGLE_CLIENT_ID: 'shelvio-e2e.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: generateSecret(),
      GOOGLE_REDIRECT_URI: `${baseUrl}/api/auth/google/callback`,
      // The e2e entrypoint sets the e2e allowlist itself (`apps/api/e2e/main.ts`).
      SIGNUP_ALLOWLIST: '',
      // Required by the config schema; the e2e API listens on a kernel-assigned port instead.
      API_PORT: '1',
      LOG_LEVEL: 'info',
      // This run's MinIO; the e2e API creates the public bucket before it starts.
      S3_ENDPOINT: minio.url,
      S3_REGION: 'us-east-1',
      S3_ACCESS_KEY_ID: CONTAINERS.minio().env.MINIO_ROOT_USER,
      S3_SECRET_ACCESS_KEY: minioPassword,
      S3_BUCKET: 'shelvio',
      IMAGE_BASE_URL: `${minio.url}/shelvio`,
    };

    const fakeGoogle = await startBundle('fake-google', env);
    owned.covers = await createCovers();
    const coversUrl = await listen(owned.covers);
    const api = await startBundle('main', {
      ...env,
      SHELVIO_E2E_PROVIDER_URL: fakeGoogle.url,
      SHELVIO_E2E_COVERS_URL: coversUrl,
    });
    await waitForUrl(api.label, `${api.url}/api/health`, { child: api.child });

    owned.frontend = createFrontend(WEB_BUNDLE, api.url);
    await close(owned.reservation);
    await listen(owned.frontend, Number(new URL(baseUrl).port));
    await waitForUrl('Web app', `${baseUrl}/`);

    // Only public addresses: never credentials, tokens or browser state.
    const addresses = {
      runId,
      baseUrl,
      apiUrl: api.url,
      providerUrl: fakeGoogle.url,
      minioUrl: minio.url,
      coversUrl,
    };
    await writeFile(resolve(directory, 'stack.json'), JSON.stringify(addresses, null, 2));
    return { ...addresses, directory, cleanup };
  } catch (error) {
    try {
      await cleanup();
    } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], error.message);
    }
    throw error;
  }
}
