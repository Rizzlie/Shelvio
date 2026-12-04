# api-identity-feature

`@shelvio/api/identity/feature` (`scope:api`, `type:feature`): the Identity module's Nest module and thin controllers over `@shelvio/api/identity/domain`.

`IdentityModule.forRootAsync({ useFactory })` takes Identity's dependencies (database, Google, allowlist, account hooks, clock) and the web app's origin; the API app wires them in `apps/api/src/app/identity/identity.wiring.ts`.

## Routes (under `/api`)

| Route                       | What it does                                                                                                                                                                                                                                                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /auth/google`          | Starts a Google sign-in (`?returnTo=/path` optional) and redirects to Google.                                                                                                                                                                                       |
| `GET /auth/google/callback` | Google's redirect target (`GOOGLE_REDIRECT_URI`). Sets `__Host-session` and redirects to `APP_ORIGIN` + `returnTo`; a refused person goes to `NO_ACCESS_PATH?code=auth.inviteOnly` (or `auth.emailNotVerified`), and a callback that proves no sign-in goes to `/`. |
| `POST /auth/sign-out`       | Ends this device's session (other devices stay signed in) and clears `__Host-session`. 204, also when nobody was signed in. Needs `Origin: APP_ORIGIN` like every state-changing request.                                                                           |
| `GET /me`                   | The signed-in person (`Me` in `@shelvio/shared/contracts`), or 401 `auth.unauthenticated`.                                                                                                                                                                          |

The `__Host-session` cookie is `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, without `Domain`, and its `Max-Age` matches the session's expiry. When a request through `SessionGuard` (`@shelvio/api/auth`) slides the session forward (at most once a day), the response re-issues the cookie with the new `Max-Age`.

## Protecting a route

Use `SessionGuard` and `CurrentActor` from `@shelvio/api/auth` (see its README). `IdentityModule` provides and exports the `ActorResolver` behind them, `SessionActorResolver`: it reads `__Host-session`, resolves the session and, when the session slid forward, re-issues the cookie. A module whose controllers use the guard imports `IdentityModule`.

The HTTP behaviour is tested in the API app (`apps/api/src/app/identity/sign-in-and-out.spec.ts`), on an in-process Nest app with a real Postgres and the fake OIDC provider.
