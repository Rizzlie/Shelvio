import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { openSidebar } from './shell';

const notFound =
  'Nie znaleziono — ta kolekcja lub pozycja nie istnieje albo nie masz do niej dostępu.';

/** A name no other test (or the other browser project) uses, so tests can run side by side. */
const uniqueName = (base: string) => `${base} ${randomUUID().slice(0, 8)}`;

/** Creates a collection from the sidebar's "+ Nowa" and waits for its page. */
async function createCollection(page: Page, name: string): Promise<string> {
  const sidebar = await openSidebar(page);
  await sidebar.getByRole('button', { name: 'Nowa' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nowa kolekcja' });
  await dialog.getByLabel('Nazwa').fill(name);
  await dialog.getByRole('button', { name: 'Utwórz' }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  return page.url();
}

test('the seeded collection "Dom" is in the owner’s sidebar and opens', async ({ actors }) => {
  const owner = await actors.login('owner');

  const sidebar = await openSidebar(owner);
  await expect(sidebar.getByRole('heading', { name: 'Moje kolekcje' })).toBeVisible();
  await sidebar.getByRole('link', { name: 'Dom', exact: true }).click();

  await expect(owner.getByRole('heading', { name: 'Dom', level: 1 })).toBeVisible();
  await expect(owner.getByText('Właściciel', { exact: true })).toBeVisible();
});

test('the owner creates, renames and deletes a collection', async ({ actors }) => {
  const owner = await actors.login('owner');
  const name = uniqueName('Winyle');
  const renamed = uniqueName('Płyty');

  const collectionUrl = await createCollection(owner, name);
  await expect(owner.getByText('Ta kolekcja jest pusta')).toBeVisible();

  await owner.getByRole('link', { name: 'Ustawienia kolekcji' }).click();
  await expect(owner.getByRole('tab', { name: 'Ogólne' })).toHaveAttribute('aria-selected', 'true');
  await owner.getByLabel('Nazwa kolekcji').fill(renamed);
  await owner.getByRole('button', { name: 'Zapisz' }).click();
  await expect(owner.getByRole('heading', { name: renamed, level: 1 })).toBeVisible();

  // The sidebar has the new name too; opening the collection from it closes the phone drawer.
  await (await openSidebar(owner)).getByRole('link', { name: renamed }).click();
  await expect(owner).toHaveURL(collectionUrl);
  await owner.getByRole('link', { name: 'Ustawienia kolekcji' }).click();
  await owner.getByRole('button', { name: 'Usuń kolekcję' }).click();
  const confirmation = owner.getByRole('dialog', { name: `Usunąć kolekcję „${renamed}”?` });
  const deleteButton = confirmation.getByRole('button', { name: 'Usuń' });
  await expect(deleteButton).toBeDisabled();
  await confirmation.getByLabel('Wpisz nazwę kolekcji, aby potwierdzić').fill(renamed);
  await deleteButton.click();

  await expect(owner).toHaveURL('/');
  await expect((await openSidebar(owner)).getByRole('link', { name: renamed })).toHaveCount(0);
  await owner.goto(collectionUrl);
  await expect(owner.getByText(notFound)).toBeVisible();
});

test('someone else opening a collection’s address sees "Nie znaleziono"', async ({ actors }) => {
  const owner = await actors.login('owner');
  const collectionUrl = await createCollection(owner, uniqueName('Prywatna'));

  const contributor = await actors.login('contributor', { openingAt: collectionUrl });

  await expect(contributor.getByText(notFound)).toBeVisible();
  await expect(contributor).toHaveURL(collectionUrl);
});
