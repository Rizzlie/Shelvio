import { Controller, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { type Actor, CurrentActor, SessionGuard } from '@shelvio/api/auth';
import { ValidationFailed } from '@shelvio/api/errors';
import { Media } from '@shelvio/api/media/domain';
import { PHOTO_LIMITS, type UploadedPhoto } from '@shelvio/shared/contracts';
import { PhotoUploadInterceptor } from './photo-upload.interceptor';

/** The multipart field the photo travels in. */
export const PHOTO_FIELD = 'file';

/** The part of multer's file this controller reads. */
interface UploadedFileBytes {
  buffer: Buffer;
}

/** Uploads to Media. The session guard runs first, so an anonymous upload is never read. */
@Controller('images')
@UseGuards(SessionGuard)
export class ImagesController {
  constructor(private readonly media: Media) {}

  /** One photo in the `file` field of a multipart body; 201 `UploadedPhoto`, linked to nothing. */
  @Post('photos')
  @UseInterceptors(
    PhotoUploadInterceptor,
    FileInterceptor(PHOTO_FIELD, { limits: { fileSize: PHOTO_LIMITS.maxBytes, files: 1 } }),
  )
  upload(
    @CurrentActor() actor: Actor,
    @UploadedFile() file: UploadedFileBytes | undefined,
  ): Promise<UploadedPhoto> {
    if (!file) throw new ValidationFailed('common.invalid', { field: PHOTO_FIELD });
    return this.media.uploadPhoto(actor, file.buffer);
  }
}
