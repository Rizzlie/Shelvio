import type { Locator } from '@playwright/test';
import { expect } from './fixtures';

/** The picture's image has loaded, and with this natural width. */
export async function expectLoaded(image: Locator, width: number) {
  await expect(image).toBeVisible();
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
    .toBe(width);
}
