import { expect, test } from './fixtures';
import { openSidebar } from './shell';

test('signing out from the sidebar returns to the sign-in screen, and a reload stays signed out', async ({
  actors,
}) => {
  const owner = await actors.login('owner');

  const sidebar = await openSidebar(owner);
  await sidebar.getByRole('button', { name: 'Wyloguj' }).click();

  await expect(owner).toHaveURL(/\/login$/);
  await expect(owner.getByRole('link', { name: 'Zaloguj przez Google' })).toBeVisible();

  await owner.reload();
  await expect(owner.getByRole('link', { name: 'Zaloguj przez Google' })).toBeVisible();
  await owner.goto('/');
  await expect(owner).toHaveURL(/\/login$/);
  await expect(owner.getByText('Ola Właścicielka')).toHaveCount(0);
});

test('signing out on one device keeps the other device signed in', async ({ actors }) => {
  const laptop = await actors.login('owner');
  const phone = await actors.login('owner');

  await (await openSidebar(laptop)).getByRole('button', { name: 'Wyloguj' }).click();
  await expect(laptop).toHaveURL(/\/login$/);

  await phone.reload();
  await expect((await openSidebar(phone)).getByText('Ola Właścicielka')).toBeVisible();
});
