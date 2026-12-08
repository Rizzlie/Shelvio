import { ValidationFailed } from '@shelvio/api/errors';
import { violates } from './unique-violation';

/** The unique index that keeps a photo on one item at most, deleted items included. */
const PHOTO_KEY = 'items_photo_image_id_key';

/**
 * Runs a write that links the photo `imageId` (or none) to an item. When another item has it
 * already, Postgres refuses the write, which becomes `image.notLinkable`: two people linking the
 * same photo at once can't both win.
 */
export async function linkingPhoto<T>(imageId: string | null, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (imageId !== null && violates(error, PHOTO_KEY)) {
      throw new ValidationFailed('image.notLinkable', { imageId });
    }
    throw error;
  }
}
