import type { Page } from '@playwright/test';
import { createCollection, uniqueName } from './collections';
import { expect, test } from './fixtures';
import { addByHand } from './item-form';
import { itemAction } from './item-page';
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
  await addByHand(owner);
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

test('the owner moves a tagged item on a shelf to another collection', async ({ actors }) => {
  const owner = await actors.login('owner');
  const target = uniqueName('Działka');
  const targetUrl = await createCollection(owner, target);
  await owner.goto(`${targetUrl}/settings/organisation`);
  await addEntry(owner, 'Tagi', 'Nowy tag', 'Lektura');

  const source = uniqueName('Biblioteczka');
  const sourceUrl = await createCollection(owner, source);
  await owner.goto(`${sourceUrl}/settings/organisation`);
  await addEntry(owner, 'Półki', 'Nowa półka', 'Regał');
  await addEntry(owner, 'Tagi', 'Nowy tag', 'lektura');
  await owner.goto(sourceUrl);
  await addByHand(owner);
  await owner.getByLabel('Tytuł', { exact: true }).fill('Faraon');
  await owner.getByRole('combobox', { name: 'Półka' }).click();
  await owner.getByRole('option', { name: 'Regał' }).click();
  const tagSearch = owner.getByRole('combobox', { name: 'Szukaj tagu' });
  await tagSearch.fill('lek');
  await owner.getByRole('option', { name: 'lektura', exact: true }).click();
  await tagSearch.fill('klasyka');
  await owner.getByRole('option', { name: 'Utwórz tag „klasyka”' }).click();
  // The new tag is on the item only once the API has created it.
  await expect(owner.locator('app-tags-field mat-chip-row')).toHaveText(['lektura', 'klasyka']);
  await owner.getByRole('button', { name: 'Zapisz' }).click();
  await owner.locator('mat-snack-bar-container').getByRole('button', { name: 'Zobacz' }).click();
  await expect(owner.getByRole('heading', { name: 'Faraon', level: 1 })).toBeVisible();

  await itemAction(owner, 'Przenieś');
  const dialog = owner.getByRole('dialog', { name: 'Przenieś „Faraon”' });
  await expect(dialog).toContainText(
    'Półka zostanie wyczyszczona, tagi zostaną dopasowane po nazwie.',
  );
  await dialog.getByRole('combobox', { name: 'Do kolekcji' }).click();
  await expect(owner.getByRole('option', { name: source })).toHaveCount(0);
  await owner.getByRole('option', { name: target }).click();
  await dialog.getByRole('button', { name: 'Przenieś' }).click();

  await expect(owner.getByText(`Przeniesiono do kolekcji „${target}”`)).toBeVisible();
  await expect(dialog).toHaveCount(0);
  const organisation = owner.locator('section').filter({ hasText: 'Organizacja i klasyfikacja' });
  await expect(organisation).toContainText(target);
  await expect(organisation).not.toContainText('Regał');
  await expect(organisation.locator('.tags li')).toHaveText(['klasyka', 'Lektura']);

  // Stored: the target now counts the matched tag and the created one, the source keeps its tags.
  await owner.goto(`${targetUrl}/settings/organisation`);
  await expect(list(owner, 'Tagi').locator('.name')).toHaveText(['klasyka', 'Lektura']);
  await expect(list(owner, 'Tagi').locator('.count')).toHaveText(['1 pozycja', '1 pozycja']);
  await owner.goto(`${sourceUrl}/settings/organisation`);
  await expect(list(owner, 'Półki').locator('.count')).toHaveText(['0 pozycji']);
  await expect(list(owner, 'Tagi').locator('.count')).toHaveText(['0 pozycji', '0 pozycji']);
});
