import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { signalStore, withMethods } from '@ngrx/signals';
import {
  type ErrorCode,
  type ErrorParams,
  PHOTO_LIMITS,
  UploadedPhoto,
} from '@shelvio/shared/contracts';
import { problemOf } from '@shelvio/web/shared/i18n';
import { firstValueFrom, map } from 'rxjs';
import { photosUrl } from './catalog-api';

/** The longer side photos are shrunk to before uploading, so phones send less (spec "Media"). */
export const UPLOAD_MAX_SIDE = 2400;

/** The size a picture is drawn at for upload: fitting `maxSide`, or `undefined` if it already does. */
export function downscaledSize(
  width: number,
  height: number,
  maxSide = UPLOAD_MAX_SIDE,
): { width: number; height: number } | undefined {
  const scale = maxSide / Math.max(width, height);
  return scale < 1
    ? { width: Math.round(width * scale), height: Math.round(height * scale) }
    : undefined;
}

/**
 * The photo as it will be uploaded: shrunk to `UPLOAD_MAX_SIDE` and re-encoded as WebP (which
 * keeps a PNG's transparency) when it is larger, upright as its EXIF orientation says (the server
 * strips the metadata anyway). The file as it is when the browser can't decode it (the server then
 * names the problem) or has no `OffscreenCanvas`.
 */
async function prepare(file: Blob): Promise<Blob> {
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') {
    return file;
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file;
  }
  try {
    const size = downscaledSize(bitmap.width, bitmap.height);
    if (!size) return file;
    const canvas = new OffscreenCanvas(size.width, size.height);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, size.width, size.height);
    // A browser without a WebP encoder answers PNG, which the API takes too.
    return await canvas.convertToBlob({ type: 'image/webp', quality: 0.9 });
  } finally {
    bitmap.close();
  }
}

/** The codes of a photo the API refuses for what the file is. */
const PHOTO_REFUSALS = [
  'image.tooLarge',
  'image.unsupportedType',
  'image.tooManyPixels',
] as const satisfies readonly ErrorCode[];

/** A photo the API refused for what the file is, with the problem's params (`maxBytes`, …). */
export interface PhotoRefused {
  readonly refused: (typeof PHOTO_REFUSALS)[number];
  readonly params: ErrorParams;
}

/** What an upload comes back with: the stored photo, or why the file was refused. */
export type PhotoUploadResult = UploadedPhoto | PhotoRefused;

/** Whether an upload was refused for what the file is. */
export const isPhotoRefused = (result: PhotoUploadResult): result is PhotoRefused =>
  'refused' in result;

const isRefusal = (code: ErrorCode | undefined): code is PhotoRefused['refused'] =>
  (PHOTO_REFUSALS as readonly (ErrorCode | undefined)[]).includes(code);

/**
 * Uploads photos for the item form before any item links them (ADR 0006: provide it in the view
 * that uploads). `upload` answers the `UploadedPhoto` the form links when the item is saved
 * (`photoImageId`, `ItemStore.setPhoto`), or `PhotoRefused` for a file the API refuses; a file
 * still over 10 MB after shrinking is refused the same way without being sent. Anything else is
 * thrown.
 */
export const PhotoUploadStore = signalStore(
  withMethods(() => {
    const http = inject(HttpClient);
    return {
      async upload(file: Blob): Promise<PhotoUploadResult> {
        const photo = await prepare(file);
        if (photo.size > PHOTO_LIMITS.maxBytes) {
          return { refused: 'image.tooLarge', params: { maxBytes: PHOTO_LIMITS.maxBytes } };
        }
        const body = new FormData();
        body.append('file', photo, file instanceof File ? file.name : 'photo');
        try {
          return await firstValueFrom(
            http.post(photosUrl, body).pipe(map((answer) => UploadedPhoto.parse(answer))),
          );
        } catch (error) {
          const problem = problemOf(error);
          if (problem && isRefusal(problem.code)) {
            return { refused: problem.code, params: problem.params };
          }
          throw error;
        }
      },
    };
  }),
);
