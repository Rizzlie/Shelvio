import { ValidationFailed } from '@shelvio/api/errors';
import { IMAGE_VARIANT_SIZES, PHOTO_LIMITS } from '@shelvio/shared/contracts';
import sharp from 'sharp';

/** A type `uploadPhoto` accepts, as its first bytes reveal it. */
export type PhotoType = (typeof PHOTO_LIMITS.types)[number];

/** A variant's name: `thumb` for lists and dialogs, `large` for the item page. */
export type VariantName = keyof typeof IMAGE_VARIANT_SIZES;

/** One stored size of an image, encoded as WebP. */
export interface Variant {
  bytes: Uint8Array;
  width: number;
  height: number;
}

/** The signature each accepted type starts with; `undefined` bytes may be anything. */
const SIGNATURES: Record<PhotoType, readonly (number | undefined)[]> = {
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  // "RIFF", four bytes of length, "WEBP".
  'image/webp': [
    0x52,
    0x49,
    0x46,
    0x46,
    undefined,
    undefined,
    undefined,
    undefined,
    0x57,
    0x45,
    0x42,
    0x50,
  ],
};

/** The file's type by its first bytes ("magic bytes"), whatever its name or declared type. */
export function sniffPhotoType(bytes: Uint8Array): PhotoType | undefined {
  return PHOTO_LIMITS.types.find((type) =>
    SIGNATURES[type].every((byte, index) => byte === undefined || bytes[index] === byte),
  );
}

const unsupportedType = () => new ValidationFailed('image.unsupportedType');

/** Runs a decoding step; a file sharp can't decode is not an image we accept. */
async function decoding<T>(step: () => Promise<T>): Promise<T> {
  try {
    return await step();
  } catch {
    throw unsupportedType();
  }
}

/**
 * The image's `thumb` and `large` WebP variants: upright as its EXIF orientation says, scaled to
 * fit the variant's size on the longer side (never enlarged), and without any metadata (EXIF,
 * GPS, ICC, XMP), which sharp drops unless asked to keep it. Refuses a file that isn't a JPEG, PNG
 * or WebP image (`image.unsupportedType`) and one over `PHOTO_LIMITS.maxPixels`
 * (`image.tooManyPixels`), before decoding its pixels.
 */
export async function makeVariants(bytes: Uint8Array): Promise<Record<VariantName, Variant>> {
  if (!sniffPhotoType(bytes)) throw unsupportedType();
  const input = () => sharp(bytes, { limitInputPixels: PHOTO_LIMITS.maxPixels });

  const { width, height } = await decoding(() => sharp(bytes).metadata());
  if (width * height > PHOTO_LIMITS.maxPixels) {
    throw new ValidationFailed('image.tooManyPixels', { maxPixels: PHOTO_LIMITS.maxPixels });
  }

  const variant = async (size: number): Promise<Variant> => {
    const { data, info } = await input()
      .autoOrient()
      .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    return { bytes: data, width: info.width, height: info.height };
  };
  const [thumb, large] = await decoding(() =>
    Promise.all([variant(IMAGE_VARIANT_SIZES.thumb), variant(IMAGE_VARIANT_SIZES.large)]),
  );
  return { thumb, large };
}
