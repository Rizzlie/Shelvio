import { access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { start, stop } from './process.mjs';
import { startStack, systemEnvironment, workspace } from './stack.mjs';

/**
 * `nx run web-e2e:e2e-fullstack`: starts an isolated stack, runs Playwright against it and cleans
 * up, also when the tests fail or the run is interrupted. Extra arguments go to Playwright.
 * `--inspect` (the `inspect` configuration) starts the stack and waits for manual browsing instead.
 */
const inspect = process.argv.includes('--inspect');
const playwrightArgs = process.argv.slice(2).filter((arg) => arg !== '--inspect');

let startup;
let stack;
let tests;
let interrupted = false;

async function interrupt() {
  if (interrupted) return;
  interrupted = true;
  try {
    await stop(tests);
    await (stack ?? (await startup?.catch(() => undefined)))?.cleanup();
  } finally {
    process.exit(130);
  }
}
process.on('SIGINT', interrupt);
process.on('SIGTERM', interrupt);

/** Reports an error, with each cause of an `AggregateError`, and marks the run failed. */
function fail(error) {
  console.error(error.message);
  for (const cause of error.errors ?? []) console.error(`  - ${cause.message}`);
  process.exitCode = 1;
}

function waitForStopFile(path) {
  return new Promise((resolveStop) => {
    const timer = setInterval(() => {
      access(path)
        .then(() => {
          clearInterval(timer);
          resolveStop();
        })
        .catch(() => undefined);
    }, 500);
  });
}

try {
  startup = startStack();
  stack = await startup;
  if (interrupted) process.exit(130);
  console.log(`E2E stack ${stack.runId} is up on ${stack.baseUrl}`);
  if (inspect) {
    const stopFile = resolve(stack.directory, 'stop');
    console.log(
      'Sign in as owner, contributor, viewer, invited or outsider on the fake Google page.\n' +
        `Press Ctrl+C, or create ${stopFile}, to stop and clean up.`,
    );
    await waitForStopFile(stopFile);
  } else {
    tests = start(
      process.execPath,
      [
        resolve(workspace, 'node_modules/@playwright/test/cli.js'),
        'test',
        '--config=apps/web-e2e/playwright.config.mts',
        ...playwrightArgs,
      ],
      {
        cwd: workspace,
        // Public addresses only: the tests reach the stack through the browser.
        env: {
          ...systemEnvironment(),
          SHELVIO_E2E_RUN_ID: stack.runId,
          SHELVIO_E2E_BASE_URL: stack.baseUrl,
        },
      },
    );
    const { code } = await tests.completion;
    if (code !== 0) throw new Error(`Playwright failed (exit ${code})`);
  }
} catch (error) {
  fail(error);
} finally {
  try {
    await stack?.cleanup();
  } catch (error) {
    fail(error);
  }
}
