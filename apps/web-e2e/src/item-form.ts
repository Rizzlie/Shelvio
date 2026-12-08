import type { Page } from '@playwright/test';
import { expect } from './fixtures';

/**
 * Saves "Dodaj pozycję", then opens the new item from the snackbar's "Zobacz". A previous save's
 * snackbar has the same text, so this waits for it to close first (it stays 6 seconds).
 */
export async function saveAndView(page: Page, collection: string) {
  const snackBars = page.locator('mat-snack-bar-container');
  await expect(snackBars).toHaveCount(0, { timeout: 10_000 });
  await page.getByRole('button', { name: 'Zapisz' }).click();
  await expect(snackBars).toContainText(`Dodano do kolekcji ${collection}`);
  await snackBars.getByRole('button', { name: 'Zobacz' }).click();
}
