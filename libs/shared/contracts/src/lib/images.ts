import * as z from 'zod';

/*
 * Images (spec "Media"): covers copied from metadata sources and photos the person uploads. Each
 * is stored as two WebP variants behind unguessable public URLs (ADR-0005).
 */

/** A cover comes from a metadata source; a photo is the person's own picture of their copy. */
export const ImageKind = z.enum(['cover', 'photo']);
export type ImageKind = z.infer<typeof ImageKind>;

/** What `POST /api/images/photos` accepts and the form checks before uploading. */
export const PHOTO_LIMITS = {
  /** The largest file accepted, in bytes (`image.tooLarge`). */
  maxBytes: 10 * 1024 * 1024,
  /** The most pixels a photo may have (`image.tooManyPixels`). */
  maxPixels: 40_000_000,
  /** The types recognised by their first bytes (`image.unsupportedType`). */
  types: ['image/jpeg', 'image/png', 'image/webp'],
} as const;

/** The longer side of each stored variant, in pixels; smaller images are not enlarged. */
export const IMAGE_VARIANT_SIZES = { thumb: 480, large: 1200 } as const;

/**
 * A stored image as items show it: the `thumb` variant for lists and dialogs, `large` for the
 * item page. `width` and `height` are the `large` variant's, for the aspect ratio.
 */
export const Picture = z.object({
  thumbUrl: z.url(),
  largeUrl: z.url(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});
export type Picture = z.infer<typeof Picture>;

/**
 * The answer to `POST /api/images/photos`: the stored photo, not linked to any item yet. Link it
 * by passing `imageId` as `photoImageId` when creating an item, or to `PUT /api/items/{id}/photo`.
 */
export const UploadedPhoto = Picture.extend({ imageId: z.uuid() });
export type UploadedPhoto = z.infer<typeof UploadedPhoto>;
