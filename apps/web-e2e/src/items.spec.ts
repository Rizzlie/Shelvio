import type { Page } from '@playwright/test';
import { createCollection, uniqueName } from './collections';
import { expect, test } from './fixtures';

/**
 * Saves the form, then opens the new item from the snackbar's "Zobacz". A previous save's
 * snackbar has the same text, so this waits for it to close first (it stays 6 seconds).
 */
async function saveAndView(page: Page, collection: string) {
  const snackBars = page.locator('mat-snack-bar-container');
  await expect(snackBars).toHaveCount(0, { timeout: 10_000 });
  await page.getByRole('button', { name: 'Zapisz' }).click();
  await expect(snackBars).toContainText(`Dodano do kolekcji ${collection}`);
  await snackBars.getByRole('button', { name: 'Zobacz' }).click();
}

test('the owner adds a book and a record by hand and finds each on its page and in the collection', async ({
  actors,
}) => {
  const owner = await actors.login('owner');
  const collection = uniqueName('Półka');
  const collectionUrl = await createCollection(owner, collection);

  await owner.getByRole('link', { name: 'Dodaj pierwszą pozycję' }).click();
  await expect(owner.getByRole('heading', { name: 'Dodaj pozycję', level: 1 })).toBeVisible();
  await expect(owner.getByLabel('Do kolekcji')).toContainText(collection);
  await expect(owner.getByRole('radio', { name: 'Książka' })).toBeChecked();
  await owner.getByLabel('Tytuł', { exact: true }).fill('Solaris');
  await owner.getByLabel('Wydawca').fill('Wydawnictwo Literackie');
  await owner.getByLabel('ISBN', { exact: true }).fill('83-7054-153-4');
  await expect(owner.getByText('Zapisany jako ISBN-13: 978-83-7054-153-8')).toBeVisible();
  await owner.getByRole('button', { name: 'Zapisz' }).click();
  await expect(owner.getByText(`Dodano do kolekcji ${collection}`)).toBeVisible();

  // The form starts over for the next item, in the same collection; this one is a record.
  await expect(owner.getByLabel('Tytuł', { exact: true })).toHaveValue('');
  await owner.getByRole('radio', { name: 'Winyl' }).click();
  await owner.getByLabel('Tytuł', { exact: true }).fill('Astigmatic');
  await owner.getByLabel('Wytwórnia').fill('Polskie Nagrania');
  await owner.getByRole('radio', { name: '12″' }).click();
  await owner.getByRole('radio', { name: '33⅓' }).click();
  await saveAndView(owner, collection);

  await expect(owner.getByRole('heading', { name: 'Astigmatic', level: 1 })).toBeVisible();
  await expect(owner.getByText('Polskie Nagrania')).toBeVisible();
  await expect(owner.getByText('12″, 33⅓ RPM')).toBeVisible();

  await owner.getByRole('link', { name: collection }).first().click();
  await expect(owner).toHaveURL(collectionUrl);
  const items = owner.locator('ul.items');
  await expect(items.getByRole('link')).toHaveText(['Astigmatic', 'Solaris']);

  await items.getByRole('link', { name: 'Solaris' }).click();
  await expect(owner.getByRole('heading', { name: 'Solaris', level: 1 })).toBeVisible();
  await expect(owner.getByText('978-83-7054-153-8')).toBeVisible();
  await expect(owner.getByText('Wydawnictwo Literackie')).toBeVisible();
});
