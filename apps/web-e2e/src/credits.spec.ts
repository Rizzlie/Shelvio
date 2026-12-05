import { randomUUID } from 'node:crypto';
import type { Locator, Page } from '@playwright/test';
import { createCollection, uniqueName } from './collections';
import { expect, test } from './fixtures';

/**
 * Adds a row to "Twórcy", types `query` into its autocomplete and picks the option `option`
 * names: an existing creator or "Utwórz „…”".
 */
async function credit(page: Page, query: string, option: string | RegExp) {
  await page.getByRole('button', { name: 'Dodaj twórcę' }).click();
  await page.getByRole('combobox', { name: 'Twórca' }).fill(query);
  await page.getByRole('option', { name: option }).click();
}

/** Picks `role` in the role select of `row`. */
async function chooseRole(page: Page, row: Locator, role: string) {
  await row.getByRole('combobox', { name: 'Rola' }).click();
  await page.getByRole('option', { name: role, exact: true }).click();
}

/**
 * Drags `row` by its handle to where `target` is, in small steps, as the CDK's drag and drop
 * needs to notice the pointer moving.
 */
async function dragAbove(page: Page, row: Locator, target: Locator) {
  const handle = row.getByRole('button', { name: 'Przeciągnij, aby zmienić kolejność' });
  const from = await handle.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error('A row to drag is not on screen');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, to.y + 4, { steps: 20 });
  await page.mouse.up();
}

test('the owner credits a new author, then that author and a new translator, reordered by dragging', async ({
  actors,
}) => {
  const owner = await actors.login('owner');
  const collection = uniqueName('Półka');
  await createCollection(owner, collection);
  // Creators are shared by every account and both browser projects, so each run names its own.
  const tag = randomUUID().slice(0, 6);
  const author = `Olga Tokarczuk-${tag}`;
  const translator = `Jennifer Croft-${tag}`;

  // A first book creates the author.
  await owner.getByRole('link', { name: 'Dodaj pierwszą pozycję' }).click();
  await owner.getByLabel('Tytuł', { exact: true }).fill('Prawiek i inne czasy');
  await credit(owner, author, `Utwórz „${author}”`);
  await expect(owner.getByLabel('Nazwa do sortowania')).toHaveValue(`Tokarczuk-${tag}, Olga`);
  await owner.getByRole('button', { name: 'Zapisz' }).click();
  await expect(owner.getByText(`Dodano do kolekcji ${collection}`)).toBeVisible();

  // The second credits a new translator first, then finds the author by the sort name.
  await expect(owner.locator('app-credit-row')).toHaveCount(0);
  await owner.getByLabel('Tytuł', { exact: true }).fill('Bieguni');
  await credit(owner, translator, `Utwórz „${translator}”`);
  const rows = owner.locator('app-credit-row');
  await chooseRole(owner, rows.nth(0), 'tłumacz');
  await credit(owner, `tokarczuk-${tag}, olga`, new RegExp(`^${author}`));
  await expect(rows.nth(1)).toContainText(author);
  await expect(rows.nth(1).getByRole('textbox')).toHaveCount(0);

  await dragAbove(owner, rows.nth(1), rows.nth(0));
  await expect(rows.nth(0)).toContainText(author);
  await expect(rows.nth(1)).toContainText(translator);

  const snackBars = owner.locator('mat-snack-bar-container');
  await expect(snackBars).toHaveCount(0, { timeout: 10_000 });
  await owner.getByRole('button', { name: 'Zapisz' }).click();
  await snackBars.getByRole('button', { name: 'Zobacz' }).click();

  await expect(owner.getByRole('heading', { name: 'Bieguni', level: 1 })).toBeVisible();
  const credits = owner.locator('section').filter({ hasText: 'Twórcy' }).getByRole('listitem');
  await expect(credits).toHaveText([`${author} · autor`, `${translator} · tłumacz`]);

  await owner.getByRole('link', { name: collection }).first().click();
  const items = owner.locator('ul.items li');
  await expect(items).toHaveCount(2);
  for (const item of await items.all()) await expect(item).toContainText(author);
});
