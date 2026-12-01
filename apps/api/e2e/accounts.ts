import type { FakeOidcAccount } from '@shelvio/api/testing/fake-oidc';

/**
 * The synthetic Google accounts the fake provider offers in e2e runs (spec "E2E stack"):
 * - `owner`: in the e2e allowlist and seeded as a user;
 * - `contributor`, `viewer`: seeded as existing users, so later specs can give them Shares;
 * - `invited`: no user; `mvp-sharing` seeds their Invitation;
 * - `outsider`: nothing at all, so the admission gate refuses them.
 */
export const E2E_ACCOUNT_NAMES = ['owner', 'contributor', 'viewer', 'invited', 'outsider'] as const;

export type E2eAccountName = (typeof E2E_ACCOUNT_NAMES)[number];

const PROFILES: Record<E2eAccountName, string> = {
  owner: 'Ola Właścicielka',
  contributor: 'Kasia Współpracowniczka',
  viewer: 'Wiktor Widz',
  invited: 'Iga Zaproszona',
  outsider: 'Olek Obcy',
};

export const e2eAccounts: Record<E2eAccountName, FakeOidcAccount> = Object.fromEntries(
  E2E_ACCOUNT_NAMES.map((name, index) => [
    name,
    {
      // Google's `sub` is a 21-digit number.
      sub: `10000000000000000000${index + 1}`,
      email: `${name}@example.test`,
      emailVerified: true,
      name: PROFILES[name],
      picture: `https://example.test/avatars/${name}.png`,
    },
  ]),
) as Record<E2eAccountName, FakeOidcAccount>;
