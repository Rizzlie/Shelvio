import type { Locator, Page } from '@playwright/test';

/**
 * The signed-in shell's sidebar: beside the page on a desktop, a drawer behind "Otwórz menu" on a
 * phone, which this opens first.
 */
export async function openSidebar(page: Page): Promise<Locator> {
  const menuButton = page.getByRole('button', { name: 'Otwórz menu' });
  if (await menuButton.isVisible()) await menuButton.click();
  return page.locator('mat-sidenav');
}
