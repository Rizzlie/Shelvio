import {
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
  expect,
  test as base,
} from '@playwright/test';

export { expect };

/**
 * The synthetic Google accounts the fake provider offers (spec "E2E stack"): `owner` is
 * allowlisted, `contributor` and `viewer` already have a user, `invited` and `outsider` have
 * nothing yet. The fake provider's page lists each as "name (`<account>@example.test`)".
 */
export type Account = 'owner' | 'contributor' | 'viewer' | 'invited' | 'outsider';

export interface Actors {
  /**
   * Signs `account` in through the real browser flow, in a browser context of its own: opens
   * `openingAt` (the app root by default) signed out, follows the sign-in screen's "Zaloguj przez
   * Google" and picks the account on the fake Google page. Resolves once the browser is back in
   * the app, wherever the sign-in sent it (a refused account lands on "Brak dostępu").
   */
  login(account: Account, options?: { openingAt?: string }): Promise<Page>;
}

export const test = base.extend<{ actors: Actors }>({
  actors: async (
    {
      browser,
      contextOptions,
      baseURL,
      viewport,
      userAgent,
      deviceScaleFactor,
      isMobile,
      hasTouch,
      locale,
      timezoneId,
      colorScheme,
    },
    use,
  ) => {
    // The project's device and `use` settings, so every actor gets the same browser as `page`.
    // `browser.newContext` applies none of them by itself: a `use` option the config starts
    // setting must be added here too.
    const options: BrowserContextOptions = {
      ...contextOptions,
      baseURL,
      viewport,
      userAgent,
      deviceScaleFactor,
      isMobile,
      locale,
      timezoneId,
      colorScheme,
      hasTouch,
    };
    const contexts: BrowserContext[] = [];
    const appOrigin = new URL(baseURL ?? '').origin;

    await use({
      async login(account, { openingAt = '/' } = {}) {
        const context = await browser.newContext(options);
        contexts.push(context);
        const page = await context.newPage();

        await page.goto(openingAt);
        await page.getByRole('link', { name: 'Zaloguj przez Google' }).click();
        await page.getByRole('link', { name: `${account}@example.test` }).click();
        await page.waitForURL((url) => url.origin === appOrigin);
        return page;
      },
    });

    await Promise.all(contexts.map((context) => context.close()));
  },
});
