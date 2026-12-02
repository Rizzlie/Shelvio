import { expect, test } from './fixtures';
import { openSidebar } from './shell';

test('owner signs in with Google and sees their name and email in the sidebar', async ({
  actors,
}) => {
  const owner = await actors.login('owner');

  await expect(owner).toHaveURL('/');
  const sidebar = await openSidebar(owner);
  await expect(sidebar.getByText('Ola Właścicielka')).toBeVisible();
  await expect(sidebar.getByText('owner@example.test')).toBeVisible();
});

// Opens the root with a query only: Shelvio has no nested signed-in route until `mvp-browse`,
// which moves this scenario to one so it also catches a lost path.
test('a page opened while signed out is where sign-in comes back to', async ({ actors }) => {
  const owner = await actors.login('owner', { openingAt: '/?widok=lista' });

  await expect(owner).toHaveURL('/?widok=lista');
  await expect((await openSidebar(owner)).getByText('Ola Właścicielka')).toBeVisible();
});

test('an outsider is refused on "Brak dostępu" and can go back to sign in', async ({ actors }) => {
  const outsider = await actors.login('outsider');

  await expect(outsider).toHaveURL(/\/no-access(\?|$)/);
  await expect(
    outsider.getByRole('heading', {
      name: 'Shelvio działa na zaproszenia. Poproś właściciela kolekcji o dostęp.',
    }),
  ).toBeVisible();

  await outsider.getByRole('link', { name: 'Wyloguj' }).click();

  await expect(outsider).toHaveURL(/\/login(\?|$)/);
  await expect(outsider.getByRole('link', { name: 'Zaloguj przez Google' })).toBeVisible();
});

test('an unknown address shows the not-found screen', async ({ page }) => {
  await page.goto('/nie-ma-takiej-strony');

  await expect(
    page.getByRole('heading', {
      name: 'Nie znaleziono — ta kolekcja lub pozycja nie istnieje albo nie masz do niej dostępu.',
    }),
  ).toBeVisible();
});
