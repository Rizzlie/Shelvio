import { expect, test } from './fixtures';
import { openSidebar } from './shell';

const aboutHeading = { name: 'O aplikacji', level: 1 } as const;

test('a signed-out visitor opens "O aplikacji" from the sign-in screen', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login(\?|$)/);

  await page.getByRole('link', { name: 'O aplikacji' }).click();

  await expect(page).toHaveURL('/o-aplikacji');
  await expect(page.getByRole('heading', aboutHeading)).toBeVisible();
  await expect(page.getByText("'Discogs' is a trademark of Zink Media, LLC.")).toBeVisible();
  await expect(page.getByRole('link', { name: 'prawa@shelvio.test' })).toHaveAttribute(
    'href',
    'mailto:prawa@shelvio.test',
  );

  await page.getByRole('link', { name: 'Wróć do Shelvio' }).click();

  await expect(page).toHaveURL(/\/login(\?|$)/);
});

test('a signed-in person opens "O aplikacji" from the sidebar', async ({ actors }) => {
  const owner = await actors.login('owner');

  const sidebar = await openSidebar(owner);
  await sidebar.getByRole('link', { name: 'O aplikacji' }).click();

  await expect(owner).toHaveURL('/o-aplikacji');
  await expect(owner.getByRole('heading', aboutHeading)).toBeVisible();

  await owner.getByRole('link', { name: 'Wróć do Shelvio' }).click();

  await expect(owner).toHaveURL('/');
  await expect((await openSidebar(owner)).getByText('Ola Właścicielka')).toBeVisible();
});
