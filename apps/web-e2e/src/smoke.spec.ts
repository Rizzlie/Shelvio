import { expect, test } from './fixtures';

test('a signed-out visitor opening the app sees the sign-in screen', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveURL(/\/login(\?|$)/);
  await expect(page.getByRole('heading', { name: 'Shelvio (deliberately broken)' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Zaloguj przez Google' })).toBeVisible();
});
