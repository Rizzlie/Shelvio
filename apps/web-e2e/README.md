# web-e2e

Playwright end-to-end tests, run against a fresh, isolated Shelvio stack per run (spec "E2E stack"). Requires a running Docker daemon.

```sh
npx nx run web-e2e:e2e-fullstack                 # start a stack, run Playwright, clean up
npx nx run web-e2e:e2e-fullstack -- --grep shell # extra arguments go to Playwright
npx nx run web-e2e:e2e-fullstack:inspect         # start a stack and wait, to click through by hand
npx nx run web-e2e:e2e-report                    # open the last HTML report
```

The target builds `web` and the e2e-only API bundle (`api:build-e2e`, see `apps/api/e2e/README.md`) first. Playwright refuses to run outside this target.

## What one run creates

All under a random 24-hex-character run id, in `environment/stack.mjs`:

1. A Postgres container (`shelvio-e2e-postgres-<runId>`, tmpfs, database `shelvio_e2e_<runId>`) and a MinIO container (`shelvio-e2e-minio-<runId>`), both labelled `shelvio.e2e.run=<runId>` and published on `127.0.0.1` only.
2. The fake Google (`fake-google.js`) on a random loopback port.
3. The cover server (`environment/covers.mjs`, in the runner itself) on a random loopback port, in place of the metadata sources' own: any `*.jpg` is one plain JPEG, except `/never.jpg`, which is never answered.
4. The e2e API (`main.js`): migrations, the seed, the public image bucket `shelvio` in MinIO, then the API on a random loopback port. Photos are stored in that MinIO and loaded by the browser straight from it.
5. The built web app and `/api` proxied to the API, on one origin `http://127.0.0.1:<port>`.

Every secret (database and MinIO passwords, OAuth client secret) is generated per run. The processes get only the system variables they need, never your `.env`.

Cleanup runs when the tests pass, fail or are interrupted. It stops the processes and removes each container only after `docker inspect` confirms its run-scoped name and label (`environment/safety.mjs`, unit-tested by `nx test web-e2e`).

Per-run files are in `dist/.playwright/environment/<runId>/`: `stack.json` (public addresses only), the `fake-google` and `main` logs, and `cleanup.json`. Playwright output is in `dist/.playwright/apps/web-e2e/`.

## Inspect mode

Prints the address and waits. Sign in as `owner` (allowlisted), `contributor`, `viewer`, `invited` or `outsider` (refused) on the fake Google page. To stop, press Ctrl+C or create the `stop` file in the run directory.

## Writing tests

Specs live in `src/` and run on `chromium-desktop` and `chromium-mobile` (Pixel 7). A test creates its own data as the signed-in actor and never changes seeded data.

Import `test` and `expect` from `src/fixtures.ts`. Its `actors.login(account)` signs a synthetic account in through the real browser flow ("Zaloguj przez Google", then the account on the fake Google page) in a fresh browser context, and returns that actor's page; `{ openingAt }` opens a deep link first. Several actors in one test each get their own context.
