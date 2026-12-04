import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { expect } from './fixtures';
import { openSidebar } from './shell';

/** A name no other test (or the other browser project) uses, so tests can run side by side. */
export const uniqueName = (base: string) => `${base} ${randomUUID().slice(0, 8)}`;

/** Creates a collection from the sidebar's "+ Nowa" and waits for its page. */
export async function createCollection(page: Page, name: string): Promise<string> {
  const sidebar = await openSidebar(page);
  await sidebar.getByRole('button', { name: 'Nowa' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nowa kolekcja' });
  await dialog.getByLabel('Nazwa').fill(name);
  await dialog.getByRole('button', { name: 'Utwórz' }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  return page.url();
}
