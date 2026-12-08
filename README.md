# Shelvio

Keeping records of books and vinyl records, shared with friends. An Nx monorepo: `apps/web` (Angular) and `apps/api` (NestJS), with libraries under `libs/`.

## Local development

Requirements: the Node version in `.node-version` and Docker.

1. `npm ci`
2. `docker compose up -d` starts Postgres and MinIO, and creates the public image bucket `shelvio` in MinIO.
3. Copy `.env.example` to `.env` and fill it in (below). The API names every missing or invalid variable at startup.
4. `npm run dev` serves the API and the web app. Open `http://localhost:4200`; the dev server forwards `/api` to the API, so the app and the API share that origin. The API applies the database migrations at startup.

`npm ci` also installs the Git hooks in `.husky/`: `commit-msg` runs the commitlint rules CI checks (conventional commits, a header of at most 100 characters), and `pre-push` refuses a branch not named `<type>/<slug>`, e.g. `feat/18b-delete-account-cli`. CI still checks the PR title, which no hook sees.

### Signing in with Google

Local development signs in with real Google, through a separate OAuth client for development. The API has no test sign-in route, switch or bypass.

1. In Google Cloud Console, open APIs & Services > Credentials and create an **OAuth client ID** of type **Web application** (configure the consent screen first if asked; "External" in testing mode is enough, with your Google account as a test user).
2. Add `http://localhost:4200/api/auth/google/callback` as an **Authorised redirect URI**. No JavaScript origin is needed.
3. In `.env`, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from the client, keep `GOOGLE_REDIRECT_URI=http://localhost:4200/api/auth/google/callback`, and put your Google email in `SIGNUP_ALLOWLIST`.
4. Open `http://localhost:4200` and click "Zaloguj przez Google". The first sign-in creates your account. An email outside the allowlist (with no Invitation) sees "Brak dostępu" and no account is created.

The session cookie is `__Host-session`, which needs `Secure`; Chromium and Firefox accept it on `http://localhost`, Safari does not, so use one of those locally.

## Operator commands

### Deleting an account

```sh
npx nx run api:delete-account --email=someone@example.com
```

Builds the API, boots it without HTTP against the `DATABASE_URL` in the environment, prints the account (id, name, email, number of sessions, and what else goes with it), and deletes it only if you type `yes`. Anything else, or the end of input, aborts. Where the API is deployed, run `node delete-account.js --email=…` next to `main.js` instead.

Deleting leaves a tombstone: the user row keeps its id, its Google account, email, name and avatar are cleared, and all its sessions end. Signing in again with the same Google account is a first sign-in through the allowlist or an Invitation. It cannot be undone. Exit code 0 means deleted; 1 means aborted, not found (unknown or already deleted email) or misconfigured; 2 means wrong arguments.
