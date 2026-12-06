import type { Page } from '@playwright/test';
import { createCollection, uniqueName } from './collections';
import { expect, test } from './fixtures';
import { openSidebar } from './shell';

/** One list of "Półki i tagi", by its heading. */
const list = (page: Page, heading: 'Półki' | 'Tagi') =>
  page.locator('app-organisation-section').filter({
    has: page.getByRole('heading', { name: heading, exact: true }),
  });

/** Adds an entry with "+ Nowa półka" / "+ Nowy tag". */
async function addEntry(page: Page, heading: 'Półki' | 'Tagi', button: string, name: string) {
  const section = list(page, heading);
  await section.getByRole('button', { name: button }).click();
  await section.getByRole('textbox').fill(name);
  await section.getByRole('button', { name: 'Zapisz' }).click();
  await expect(section.locator('li').filter({ hasText: name })).toBeVisible();
}

test('the seeded "Dom" has its shelves and tags, with their item counts', async ({ actors }) => {
  const owner = await actors.login('owner');
  await (await openSidebar(owner)).getByRole('link', { name: 'Dom', exact: true }).click();
  await owner.getByRole('link', { name: 'Ustawienia kolekcji' }).click();
  await owner.getByRole('tab', { name: 'Półki i tagi' }).click();

  await expect(list(owner, 'Półki').locator('.name')).toHaveText(['Salon', 'Sypialnia']);
  await expect(list(owner, 'Półki').locator('.count')).toHaveText(['1 pozycja', '1 pozycja']);
  await expect(list(owner, 'Tagi').locator('.name')).toHaveText([
    'do-sprzedania',
    'prezent',
    'ulubione',
  ]);
});

test('the owner organises an item on a new shelf with tags, then deletes the shelf', async ({
  actors,
}) => {
  const owner = await actors.login('owner');
  const collectionUrl = await createCollection(owner, uniqueName('Biblioteczka'));

  await owner.getByRole('link', { name: 'Ustawienia kolekcji' }).click();
  await owner.getByRole('tab', { name: 'Półki i tagi' }).click();
  await addEntry(owner, 'Półki', 'Nowa półka', 'Regał');
  await addEntry(owner, 'Tagi', 'Nowy tag', 'lektura');

  await owner.goto(collectionUrl);
  await owner.getByRole('link', { name: 'Dodaj pierwszą pozycję' }).click();
  await owner.getByLabel('Tytuł', { exact: true }).fill('Lalka');
  await owner.getByRole('combobox', { name: 'Półka' }).click();
  await owner.getByRole('option', { name: 'Regał' }).click();
  const tagSearch = owner.getByRole('combobox', { name: 'Szukaj tagu' });
  await tagSearch.fill('lek');
  await owner.getByRole('option', { name: 'lektura', exact: true }).click();
  await tagSearch.fill('klasyka');
  await owner.getByRole('option', { name: 'Utwórz tag „klasyka”' }).click();
  await expect(owner.locator('app-tags-field mat-chip-row')).toHaveText(['lektura', 'klasyka']);

  await owner.getByRole('button', { name: 'Zapisz' }).click();
  await owner.locator('mat-snack-bar-container').getByRole('button', { name: 'Zobacz' }).click();
  await expect(owner.getByRole('heading', { name: 'Lalka', level: 1 })).toBeVisible();
  const itemUrl = owner.url();
  const organisation = owner.locator('section').filter({ hasText: 'Organizacja i klasyfikacja' });
  await expect(organisation).toContainText('Regał');
  await expect(organisation.locator('.tags li')).toHaveText(['klasyka', 'lektura']);

  await owner.goto(`${collectionUrl}/settings/organisation`);
  await expect(list(owner, 'Półki').locator('.count')).toHaveText(['1 pozycja']);
  await list(owner, 'Półki').getByRole('button', { name: 'Usuń' }).click();
  const confirmation = owner.getByRole('dialog', { name: 'Usunąć półkę „Regał”?' });
  await expect(confirmation).toContainText('Pozycje z tej półki zostaną bez półki.');
  const deleted = owner.waitForResponse(
    (response) =>
      response.request().method() === 'DELETE' && response.url().includes('/api/shelves/'),
  );
  await confirmation.getByRole('button', { name: 'Usuń' }).click();
  expect((await deleted).status()).toBe(204);
  await expect(list(owner, 'Półki')).toContainText('Brak półek');

  await owner.goto(itemUrl);
  await expect(owner.getByRole('heading', { name: 'Lalka', level: 1 })).toBeVisible();
  await expect(organisation).not.toContainText('Półka');
  await expect(organisation.locator('.tags li')).toHaveText(['klasyka', 'lektura']);
});
