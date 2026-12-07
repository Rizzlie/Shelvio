import type { Page } from '@playwright/test';

/**
 * Runs one of the item page's actions: a button beside the breadcrumb on a desktop, an entry of
 * the "⋮" menu on a phone, which this opens first.
 */
export async function itemAction(page: Page, name: 'Edytuj' | 'Przenieś' | 'Usuń' | 'Mam to') {
  const more = page.getByRole('button', { name: 'Więcej działań' });
  // `isVisible()` doesn't wait, so wait for the page's title before asking about the menu.
  await page.getByRole('heading', { level: 1 }).waitFor();
  if (await more.isVisible()) {
    await more.click();
    await page.getByRole('menuitem', { name }).click();
  } else {
    await page
      .locator('.actions')
      .getByRole(name === 'Edytuj' ? 'link' : 'button', { name })
      .click();
  }
}
