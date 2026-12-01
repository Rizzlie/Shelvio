import { expect, test } from './fixtures';

test('signing out returns to the sign-in screen, and a reload stays signed out', async ({
  actors,
}) => {
  const owner = await actors.login('owner');
  await expect(owner.getByRole('heading', { name: 'Ola Właścicielka' })).toBeVisible();

  await owner.getByRole('button', { name: 'Wyloguj' }).click();

  await expect(owner).toHaveURL(/\/login$/);
  await expect(owner.getByRole('link', { name: 'Zaloguj przez Google' })).toBeVisible();

  await owner.reload();
  await expect(owner.getByRole('link', { name: 'Zaloguj przez Google' })).toBeVisible();
  await owner.goto('/');
  await expect(owner).toHaveURL(/\/login$/);
  await expect(owner.getByRole('heading', { name: 'Ola Właścicielka' })).toHaveCount(0);
});

test('signing out on one device keeps the other device signed in', async ({ actors }) => {
  const laptop = await actors.login('owner');
  const phone = await actors.login('owner');

  await laptop.getByRole('button', { name: 'Wyloguj' }).click();
  await expect(laptop).toHaveURL(/\/login$/);

  await phone.reload();
  await expect(phone.getByRole('heading', { name: 'Ola Właścicielka' })).toBeVisible();
});
