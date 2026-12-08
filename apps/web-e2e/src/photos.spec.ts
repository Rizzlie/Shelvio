import type { Locator, Page } from '@playwright/test';
import sharp from 'sharp';
import { createCollection, uniqueName } from './collections';
import { expect, test } from './fixtures';
import { saveAndView } from './item-form';
import { itemAction } from './item-page';

/** A plain JPEG of one colour, as a phone's camera would hand over (larger than `large`). */
const jpeg = async (name: string, background: string, width: number, height: number) => ({
  name,
  mimeType: 'image/jpeg',
  buffer: await sharp({ create: { width, height, channels: 3, background } })
    .jpeg()
    .toBuffer(),
});

/** Chooses `file` in Zdjęcie's file picker and waits for the uploaded preview. */
async function choosePhoto(page: Page, file: Awaited<ReturnType<typeof jpeg>>) {
  await page.locator('app-photo-field input[type="file"]').setInputFiles(file);
  await expect(page.locator('app-photo-field mat-progress-bar')).toHaveCount(0);
}

/** The picture's image has loaded from storage, and with this natural width. */
async function expectLoaded(image: Locator, width: number) {
  await expect(image).toBeVisible();
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
    .toBe(width);
}

test('the owner adds a book with a photo, sees it on its page and in the collection, then replaces and removes it', async ({
  actors,
}) => {
  const owner = await actors.login('owner');
  const collection = uniqueName('Półka');
  const collectionUrl = await createCollection(owner, collection);

  await owner.getByRole('link', { name: 'Dodaj pierwszą pozycję' }).click();
  await owner.getByLabel('Tytuł', { exact: true }).fill('Solaris');
  await expect(owner.getByText('JPEG, PNG lub WebP, do 10 MB')).toBeVisible();
  await choosePhoto(owner, await jpeg('solaris.jpg', '#b03a2e', 3000, 2000));
  // The preview is the `thumb` variant: 480 px wide.
  await expectLoaded(owner.locator('app-photo-field').getByAltText('Zdjęcie: Solaris'), 480);
  await saveAndView(owner, collection);

  // The page shows the `large` variant: the browser shrank the photo to 2400 px, the API to 1200.
  await expect(owner.getByRole('heading', { name: 'Solaris', level: 1 })).toBeVisible();
  const pagePhoto = owner.locator('aside').getByAltText('Zdjęcie: Solaris');
  await expectLoaded(pagePhoto, 1200);
  const firstUrl = await pagePhoto.getAttribute('src');

  await owner.getByRole('link', { name: collection }).first().click();
  await expect(owner).toHaveURL(collectionUrl);
  await expectLoaded(owner.locator('ul.items').getByAltText('Zdjęcie: Solaris'), 480);

  // Replacing it on edit: a portrait photo, so the large variant is 1200 px tall, 800 wide.
  await owner.locator('ul.items').getByRole('link', { name: 'Solaris' }).click();
  await itemAction(owner, 'Edytuj');
  await expectLoaded(owner.locator('app-photo-field').getByAltText('Zdjęcie: Solaris'), 480);
  await choosePhoto(owner, await jpeg('solaris-2.jpg', '#1f618d', 1600, 2400));
  await owner.getByRole('button', { name: 'Zapisz' }).click();
  await expect(owner.getByRole('heading', { name: 'Solaris', level: 1 })).toBeVisible();
  await expectLoaded(pagePhoto, 800);
  expect(await pagePhoto.getAttribute('src')).not.toBe(firstUrl);

  // Removing it: the page shows the book's placeholder.
  await itemAction(owner, 'Edytuj');
  await owner.locator('app-photo-field').getByRole('button', { name: 'Usuń' }).click();
  await expect(owner.locator('app-photo-field img')).toHaveCount(0);
  await owner.getByRole('button', { name: 'Zapisz' }).click();
  await expect(owner.getByRole('heading', { name: 'Solaris', level: 1 })).toBeVisible();
  await expect(owner.locator('aside app-item-picture')).toHaveCount(1);
  await expect(owner.locator('aside app-item-picture img')).toHaveCount(0);
});
