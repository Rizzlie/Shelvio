# E2E-only API bundle

`nx run api:build-e2e` builds this folder into `dist/apps/api-e2e`, a bundle **separate from the normal API build**: production never contains the fake sign-in. Only the `web-e2e` stack (`nx run web-e2e:e2e-fullstack`) runs it.

| Entry            | What it does                                                                                                                                                                                                                      |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fake-google.js` | Starts the fake OIDC provider (`@shelvio/api/testing/fake-oidc`) on a random loopback port with the synthetic accounts from `accounts.ts`.                                                                                        |
| `main.js`        | Applies the migrations, runs the seed (`seed/`), then starts the real `AppModule` with Google's `openid-client` metadata swapped for the fake provider's (issuer still `https://accounts.google.com`), on a random loopback port. |

`main.js` also gives the fake metadata sources covers from the runner's cover server (`SHELVIO_E2E_COVERS_URL`), and allows covers from that origin alone, in place of the live sources'. Nothing else lets covers come from loopback.

Each reports its URL by writing `{ runId, url }` to `SHELVIO_E2E_READY_FILE`.

## The guard

Before anything else, both entries pass `e2e-environment.ts`: they refuse to start unless `NODE_ENV=test` and `SHELVIO_E2E_RUN_ID` is a run id; `main.js` also requires `DATABASE_URL` to be `127.0.0.1/shelvio_e2e_<runId>` and `SHELVIO_E2E_PROVIDER_URL`, `SHELVIO_E2E_COVERS_URL` and `S3_ENDPOINT` to be on `127.0.0.1`. The refusals are unit-tested in `e2e-environment.spec.ts` (part of `nx test api`).

## Synthetic accounts and the seed

`owner`, `contributor`, `viewer`, `invited`, `outsider` (`<name>@example.test`). The seed creates users for `owner`, `contributor` and `viewer` (matched by `sub`); `main.js` sets the allowlist to `owner` alone. `invited` and `outsider` have no user. `owner` also owns the collection "Dom" (`seed/catalog.ts`), for read-only tests: shelves "Salon" and "Sypialnia", tags "prezent", "ulubione" and "do-sprzedania", and three items without images (an owned book on Salon tagged "ulubione", a wanted book with high priority tagged "prezent", and a vinyl record on Sypialnia), written through the Catalog operations.

The seed is a list of parts (`seed/index.ts`) run in order in one transaction. A later spec adds its own part file (the seed collection, Shares, the Invitation) and appends it to `SEED_PARTS`.

Files here are test code: the lint boundary rule lets them import `type:testing` libraries, like spec files.
