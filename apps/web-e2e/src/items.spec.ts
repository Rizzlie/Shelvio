import type { Page } from '@playwright/test';
import { createCollection, uniqueName } from './collections';
import { expect, test } from './fixtures';

/**
 * Runs one of the item page's actions: a button beside the breadcrumb on a desktop, an entry of
 * the "⋮" menu on a phone, which this opens first.
 */
async function itemAction(page: Page, name: 'Edytuj' | 'Usuń' | 'Mam to') {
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

/** Adds a book by hand to the collection on screen and opens its page. */
async function addBook(page: Page, collection: string, title: string) {
  await page.getByRole('link', { name: 'Dodaj pierwszą pozycję' }).click();
  await page.getByLabel('Tytuł', { exact: true }).fill(title);
  await saveAndView(page, collection);
  await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
}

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

test('the owner edits an item, is asked before losing changes, and deletes it', async ({
  actors,
}) => {
  const owner = await actors.login('owner');
  const collection = uniqueName('Półka');
  const collectionUrl = await createCollection(owner, collection);
  await addBook(owner, collection, 'Solaris');

  await itemAction(owner, 'Edytuj');
  await expect(owner.getByRole('heading', { name: 'Edytuj pozycję', level: 1 })).toBeVisible();
  await expect(owner.getByLabel('Tytuł', { exact: true })).toHaveValue('Solaris');
  await expect(owner.getByRole('radio', { name: 'Winyl' })).toHaveCount(0);
  await owner.getByLabel('Wydawca').fill('Wydawnictwo Literackie');
  await owner.getByRole('button', { name: 'Zapisz' }).click();
  await expect(owner.getByRole('heading', { name: 'Solaris', level: 1 })).toBeVisible();
  await expect(owner.getByText('Wydawnictwo Literackie')).toBeVisible();

  // Leaving with unsaved changes asks first: "Zostań" keeps them, "Odrzuć" drops them.
  await itemAction(owner, 'Edytuj');
  await owner.getByLabel('Tytuł', { exact: true }).fill('Niezwyciężony');
  await expect(owner.getByText('Niezapisane zmiany')).toBeVisible();
  await owner.getByRole('button', { name: 'Anuluj' }).click();
  const discard = owner.getByRole('dialog', { name: 'Odrzucić zmiany?' });
  await discard.getByRole('button', { name: 'Zostań' }).click();
  await expect(owner.getByLabel('Tytuł', { exact: true })).toHaveValue('Niezwyciężony');
  await owner.getByRole('button', { name: 'Anuluj' }).click();
  await discard.getByRole('button', { name: 'Odrzuć' }).click();
  await expect(owner.getByRole('heading', { name: 'Solaris', level: 1 })).toBeVisible();

  await itemAction(owner, 'Usuń');
  const confirm = owner.getByRole('dialog', { name: 'Usunąć „Solaris”?' });
  await expect(confirm).toContainText('Tej operacji nie można cofnąć.');
  await confirm.getByRole('button', { name: 'Usuń' }).click();
  await expect(owner).toHaveURL(collectionUrl);
  await expect(owner.getByRole('link', { name: 'Dodaj pierwszą pozycję' })).toBeVisible();
});

test('the owner marks a wanted book owned with a price and sees it on its page', async ({
  actors,
}) => {
  const owner = await actors.login('owner');
  const collection = uniqueName('Półka');
  await createCollection(owner, collection);
  await owner.getByRole('link', { name: 'Dodaj pierwszą pozycję' }).click();
  await owner.getByLabel('Tytuł', { exact: true }).fill('Bieguni');
  await owner.getByRole('radio', { name: 'Chcę mieć' }).click();
  await saveAndView(owner, collection);
  await expect(owner.locator('.chips')).toContainText('Chcę mieć');

  await itemAction(owner, 'Mam to');
  const dialog = owner.getByRole('dialog', { name: 'Mam to!' });
  await expect(dialog).toContainText('Bieguni');
  await expect(dialog).toContainText(collection);
  await dialog.getByLabel('Cena zakupu').fill('54,90');
  await dialog.getByRole('button', { name: 'Zapisz' }).click();

  await expect(owner.getByText('Przeniesiono do posiadanych')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(owner.locator('.chips')).toContainText('Mam');
  await expect(owner.locator('.chips')).not.toContainText('Chcę mieć');
  await expect(owner.locator('section.card')).toContainText('54,90 zł');

  // The purchase is stored: it is still there after opening the page again.
  await owner.reload();
  await expect(owner.locator('section.card')).toContainText('54,90 zł');
  await expect(owner.getByRole('button', { name: 'Mam to' })).toHaveCount(0);
});
