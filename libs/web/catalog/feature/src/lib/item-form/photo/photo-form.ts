import type { Picture, SetPhoto } from '@shelvio/shared/contracts';

/**
 * What the form's photo slot holds: the item's saved photo (`imageId: null`), a photo uploaded
 * in this form and not linked yet, `'uploading'` while one is on its way, or `null` for none.
 */
export type PhotoFormModel = { imageId: string | null; picture: Picture } | 'uploading' | null;

/** The slot holding the item's saved photo, for "Edytuj pozycję". */
export const photoFormOf = (photo: Picture | null): PhotoFormModel =>
  photo && { imageId: null, picture: photo };

/** The photo in the slot, saved or newly uploaded, if one is there (not on its way). */
const photoIn = (model: PhotoFormModel) => (model === 'uploading' ? null : model);

/** The photo the slot shows, if any. */
export const shownPhoto = (model: PhotoFormModel): Picture | null =>
  photoIn(model)?.picture ?? null;

/** The uploaded photo to link when a new item is saved (`photoImageId`), if any. */
export const newPhotoId = (model: PhotoFormModel): string | null => photoIn(model)?.imageId ?? null;

/** What saving an edit does to the item's photo, besides `PUT /items/{id}`. */
export type PhotoChange = { set: SetPhoto } | 'remove' | 'keep';

/**
 * The change from the saved photo to what the slot holds: link a newly uploaded one, remove the
 * saved one when the slot was emptied, or keep it.
 */
export function photoChange(saved: Picture | null, model: PhotoFormModel): PhotoChange {
  const imageId = newPhotoId(model);
  if (imageId) return { set: { imageId } };
  return saved && model === null ? 'remove' : 'keep';
}
