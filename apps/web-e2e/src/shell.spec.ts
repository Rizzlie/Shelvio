import { expect, test } from './fixtures';
import { openSidebar } from './shell';

test('the theme chosen in the sidebar is kept across a reload', async ({ actors }) => {
  const owner = await actors.login('owner');

  const sidebar = await openSidebar(owner);
  await sidebar.getByRole('radio', { name: 'Ciemny' }).click();
  await expect(owner.locator('html')).toHaveAttribute('data-theme-mode', 'dark');

  await owner.reload();

  await expect(owner.locator('html')).toHaveAttribute('data-theme-mode', 'dark');
  const reloaded = await openSidebar(owner);
  await expect(reloaded.getByRole('radio', { name: 'Ciemny' })).toBeChecked();
});
