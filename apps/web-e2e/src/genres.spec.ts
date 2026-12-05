import type { Page } from '@playwright/test';
import { createCollection, uniqueName } from './collections';
import { expect, test } from './fixtures';

/** Types `query` into the genre search of "Gatunki" and picks the genre `name`. */
async function chooseGenre(page: Page, query: string, name: string) {
  await page.getByRole('combobox', { name: 'Szukaj gatunku' }).fill(query);
  await page.getByRole('option', { name, exact: true }).click();
}

test('the owner adds a book with two genres and sees them as chips on its page', async ({
  actors,
}) => {
  const owner = await actors.login('owner');
  const collection = uniqueName('Półka');
  await createCollection(owner, collection);

  await owner.getByRole('link', { name: 'Dodaj pierwszą pozycję' }).click();
  await owner.getByLabel('Tytuł', { exact: true }).fill('Solaris');
  await chooseGenre(owner, 'science', 'Science fiction');
  await chooseGenre(owner, 'filozof', 'Filozofia');
  const chips = owner.locator('app-genres-field mat-chip-row');
  await expect(chips).toHaveText(['Science fiction', 'Filozofia']);

  await owner.getByRole('button', { name: 'Zapisz' }).click();
  await owner.locator('mat-snack-bar-container').getByRole('button', { name: 'Zobacz' }).click();

  await expect(owner.getByRole('heading', { name: 'Solaris', level: 1 })).toBeVisible();
  const organisation = owner.locator('section').filter({ hasText: 'Organizacja i klasyfikacja' });
  // In the list's order: Science fiction comes before Filozofia.
  await expect(organisation.locator('.genres li')).toHaveText(['Science fiction', 'Filozofia']);
});
