import { ValidationFailed } from '@shelvio/api/errors';
import { refersToMissing, violates } from './unique-violation';

/** The unique index that keeps a photo on one item at most, deleted items included. */
const PHOTO_KEY = 'items_photo_image_id_key';

/** The foreign key from an item's photo to Media's image. */
const PHOTO_FOREIGN_KEY = 'items_photo_image_id_images_id_fk';

/**
 * Runs a write that links the photo `imageId` (or none) to an item. When another item has it
 * already, Postgres refuses the write, which becomes `image.notLinkable`: two people linking the
 * same photo at once can't both win. So does a photo the orphan sweep removed after
 * `Media.assertOwnPhoto` let it through (it was a day old and still unlinked).
 */
export async function linkingPhoto<T>(imageId: string | null, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (
      imageId !== null &&
      (violates(error, PHOTO_KEY) || refersToMissing(error, PHOTO_FOREIGN_KEY))
    ) {
      throw new ValidationFailed('image.notLinkable', { imageId });
    }
    throw error;
  }
}
