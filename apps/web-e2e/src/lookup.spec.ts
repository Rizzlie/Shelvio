import type { Page } from '@playwright/test';
import { createCollection, uniqueName } from './collections';
import { expect, test } from './fixtures';
import { openAddItem, saveAndView } from './item-form';
import { expectLoaded } from './pictures';

/*
 * Szukaj on the fake metadata sources the E2E API runs with (`LOOKUP_SOURCES=fake`): the codes and
 * texts below are the scripted catalogue's (`FAKE_CATALOGUE` in the lookup domain library).
 */

/** Types `typed` into Szukaj's input and presses Enter. */
async function search(page: Page, typed: string) {
  const input = page.getByRole('searchbox', { name: 'Czego szukasz' });
  await input.fill(typed);
  await input.press('Enter');
}

/** The candidate rows' buttons. */
const candidates = (page: Page) => page.locator('app-search-panel button.candidate');

test('the owner finds a book by its ISBN, saves it from the preview and sees its source', async ({
  actors,
}) => {
  const owner = await actors.login('owner');
  const collection = uniqueName('Półka');
  await createCollection(owner, collection);
  await openAddItem(owner);

  await search(owner, '978-83-08-04918-1');
  await expect(owner.getByText('Znaleziono 1 wynik')).toBeVisible();
  await expect(candidates(owner)).toHaveCount(1);
  await expect(candidates(owner)).toContainText('Księgi Jakubowe');
  await expect(candidates(owner)).toContainText('Biblioteka Narodowa');

  await candidates(owner).click();
  const preview = owner.locator('app-candidate-preview');
  await expect(preview.getByRole('heading', { name: 'Księgi Jakubowe' })).toBeVisible();
  await expect(preview).toContainText('Olga Tokarczuk · autor');
  await expect(preview).toContainText('978-83-08-04918-1');
  await saveAndView(owner, collection);

  await expect(owner.getByRole('heading', { name: 'Księgi Jakubowe', level: 1 })).toBeVisible();
  await expect(owner.getByText('Olga Tokarczuk · autor')).toBeVisible();
  const sources = owner.locator('.sources');
  await expect(sources).toContainText('Źródła:');
  await expect(sources.getByRole('link', { name: 'Biblioteka Narodowa' })).toHaveAttribute(
    'href',
    /b0000006108474/,
  );
});

test('the owner is offered both printings of an ISBN', async ({ actors }) => {
  const owner = await actors.login('owner');
  await createCollection(owner, uniqueName('Półka'));
  await openAddItem(owner);

  await search(owner, '9788308039441');
  await expect(owner.getByText('Znaleziono 2 wyniki')).toBeVisible();
  await expect(candidates(owner).locator('.title')).toHaveText(['Bieguni', 'Bieguni']);
  await expect(candidates(owner).nth(0)).toContainText('2007');
  await expect(candidates(owner).nth(1)).toContainText('2018');
});

test('the owner searches records by text and tells the pressings apart, Discogs credited', async ({
  actors,
}) => {
  const owner = await actors.login('owner');
  await createCollection(owner, uniqueName('Płyty'));
  await openAddItem(owner);

  await owner.getByRole('radio', { name: 'Winyl' }).click();
  await search(owner, 'Komeda Astigmatic');
  await expect(owner.getByText('Znaleziono 5 wyników')).toBeVisible();
  // The most owned pressing first.
  await expect(
    candidates(owner)
      .locator('.details')
      .filter({ hasText: /Polska|Japonia/ }),
  ).toHaveText([
    /PNLP 0298 ·\s+Polska/,
    /SXL 0298 ·\s+Polska/,
    /XL 0298 ·\s+Polska/,
    /0190295573234 ·\s+Polska/,
    /ULX-122-P ·\s+Japonia/,
  ]);
  // One under each Discogs row; the preview beside the list has its own.
  const attributions = owner
    .locator('app-search-panel')
    .getByRole('link', { name: 'Data provided by Discogs.' });
  await expect(attributions).toHaveCount(5);
  await expect(attributions.first()).toHaveAttribute(
    'href',
    'https://www.discogs.com/release/9183326',
  );
});

test('the owner adds by hand what Szukaj did not find, keeping the code searched', async ({
  actors,
}) => {
  const owner = await actors.login('owner');
  await createCollection(owner, uniqueName('Półka'));
  await openAddItem(owner);

  await search(owner, '9788308123454');
  await expect(owner.getByText('Nie znaleźliśmy tej pozycji')).toBeVisible();
  // Typ and the input change afterwards without a search: "Dodaj ręcznie" keeps what was searched.
  await owner.getByRole('radio', { name: 'Winyl' }).click();
  await owner.getByRole('searchbox', { name: 'Czego szukasz' }).fill('Coś innego');
  await owner.getByRole('button', { name: 'Dodaj ręcznie' }).click();

  await expect(owner.getByRole('tab', { name: 'Ręcznie' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(owner.getByRole('radio', { name: 'Książka' })).toBeChecked();
  await expect(owner.getByLabel('ISBN', { exact: true })).toHaveValue('9788308123454');
});

test('the owner is told the search is unavailable when every source fails', async ({ actors }) => {
  const owner = await actors.login('owner');
  await createCollection(owner, uniqueName('Półka'));
  await openAddItem(owner);

  await search(owner, 'awaria');
  await expect(owner.getByText('Wyszukiwanie jest chwilowo niedostępne')).toBeVisible();
  await expect(owner.getByText('Nie znaleźliśmy tej pozycji')).toHaveCount(0);
  await expect(owner.getByRole('button', { name: 'Spróbuj ponownie' })).toBeVisible();
  await expect(owner.getByRole('button', { name: 'Dodaj ręcznie' })).toBeVisible();
});

test('the owner saves a record with the genres suggested, one taken off, onto a new shelf', async ({
  actors,
}) => {
  const owner = await actors.login('owner');
  const collection = uniqueName('Płyty');
  await createCollection(owner, collection);
  await openAddItem(owner);

  await owner.getByRole('radio', { name: 'Winyl' }).click();
  await search(owner, 'TSA Heavy Metal World');
  await expect(owner.getByText('Znaleziono 1 wynik')).toBeVisible();
  // On a phone the preview is a screen of its own, opened by choosing the row.
  await candidates(owner).click();
  const preview = owner.locator('app-candidate-preview');
  await expect(preview.getByRole('heading', { name: 'Heavy Metal World' })).toBeVisible();
  // The source's Heavy Metal and Hard Rock styles suggest Rock and Metal, in the list's order.
  const suggestions = preview.locator('mat-chip');
  await expect(suggestions).toHaveText([/Rock\s+sugerowany/, /Metal\s+sugerowany/]);
  await expect(preview.getByRole('radio', { name: 'Mam' })).toBeChecked();
  await expect(preview.getByRole('combobox', { name: 'Półka' })).toHaveText('Bez półki');

  await preview.getByRole('button', { name: 'Usuń gatunek Rock' }).click();
  await expect(suggestions).toHaveText([/Metal\s+sugerowany/]);
  await preview.getByRole('combobox', { name: 'Półka' }).click();
  await owner.getByRole('option', { name: 'Nowa półka' }).click();
  const dialog = owner.getByRole('dialog', { name: 'Nowa półka' });
  await dialog.getByLabel('Nazwa półki').fill('Metal z PRL');
  await dialog.getByRole('button', { name: 'Utwórz' }).click();
  await expect(preview.getByRole('combobox', { name: 'Półka' })).toHaveText('Metal z PRL');
  await saveAndView(owner, collection);

  await expect(owner.getByRole('heading', { name: 'Heavy Metal World', level: 1 })).toBeVisible();
  const organisation = owner.locator('section').filter({ hasText: 'Organizacja i klasyfikacja' });
  await expect(organisation).toContainText('Metal z PRL');
  await expect(organisation.locator('.genres li')).toHaveText(['Metal']);
});

test('the preview says a book is already in a collection, and "Zobacz" opens it', async ({
  actors,
}) => {
  const owner = await actors.login('owner');
  await createCollection(owner, uniqueName('Półka'));
  await openAddItem(owner);

  // The seed's "Dom" owns this ISBN, and the oldest owned copy is the one named.
  await search(owner, '9788308049181');
  await candidates(owner).click();
  const preview = owner.locator('app-candidate-preview');
  await expect(preview.getByText('Masz już tę pozycję w kolekcji Dom')).toBeVisible();
  await expect(preview.getByRole('button', { name: 'Zapisz' })).toBeEnabled();

  await preview.getByRole('link', { name: 'Zobacz' }).click();
  await expect(owner.getByRole('heading', { name: 'Księgi Jakubowe', level: 1 })).toBeVisible();
  await expect(owner.getByRole('link', { name: 'Dom' }).first()).toBeVisible();
});

test('the owner sees a book’s cover while choosing it, then its copy on the item page and in the list', async ({
  actors,
}) => {
  const owner = await actors.login('owner');
  const collection = uniqueName('Półka');
  const collectionUrl = await createCollection(owner, collection);
  await openAddItem(owner);

  // From BN, whose cover is e-ISBN's: 1000 × 1500 at its source.
  await search(owner, '9788308049181');
  const cover = 'Okładka: Księgi Jakubowe';
  await expectLoaded(candidates(owner).getByAltText(cover), 1000);
  await candidates(owner).click();
  const preview = owner.locator('app-candidate-preview');
  await expectLoaded(preview.getByAltText(cover), 1000);
  await preview.getByRole('button', { name: 'Edytuj szczegóły' }).click();
  await expectLoaded(owner.locator('app-photo-field').getByAltText(cover), 1000);
  await saveAndView(owner, collection);

  // Shelvio's own copy: the `large` variant is 1200 px tall, `thumb` 480.
  const pageCover = owner.locator('aside').getByAltText(cover);
  await expectLoaded(pageCover, 800);
  expect(await pageCover.getAttribute('src')).toContain('/shelvio/');
  await owner.getByRole('link', { name: collection }).first().click();
  await expect(owner).toHaveURL(collectionUrl);
  await expectLoaded(owner.locator('ul.items').getByAltText(cover), 320);
});

test('the owner saves a book whose cover never comes, without it', async ({ actors }) => {
  // Saving waits 10 seconds for the cover before it goes on without it.
  test.slow();
  const owner = await actors.login('owner');
  const collection = uniqueName('Półka');
  await createCollection(owner, collection);
  await openAddItem(owner);

  await search(owner, '9788308060209');
  await expect(owner.getByText('Znaleziono 1 wynik')).toBeVisible();
  await candidates(owner).click();
  const preview = owner.locator('app-candidate-preview');
  await expect(preview.locator('app-item-picture .placeholder')).toBeVisible();
  await saveAndView(owner, collection, { timeout: 20_000 });

  await expect(owner.getByRole('heading', { name: 'Empuzjon', level: 1 })).toBeVisible();
  await expect(owner.locator('aside app-item-picture')).toHaveCount(1);
  await expect(owner.locator('aside app-item-picture img')).toHaveCount(0);
});
