import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  PayloadTooLargeException,
} from '@nestjs/common';
import { TooLarge } from '@shelvio/api/errors';
import { PHOTO_LIMITS } from '@shelvio/shared/contracts';
import type { Request } from 'express';
import { catchError, type Observable, throwError } from 'rxjs';

/** Room for the multipart boundaries and part headers around the file. */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

const tooLarge = () => new TooLarge('image.tooLarge', { maxBytes: PHOTO_LIMITS.maxBytes });

/**
 * Wraps the multipart parser of the photo upload so an oversized file is `image.tooLarge`, never
 * buffered whole: a declared `Content-Length` over the limit is refused before the body is read,
 * and a body without one is cut off by the parser's `fileSize` limit as soon as it passes it.
 */
@Injectable()
export class PhotoUploadInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const length = Number(context.switchToHttp().getRequest<Request>().headers['content-length']);
    if (length > PHOTO_LIMITS.maxBytes + MULTIPART_OVERHEAD_BYTES) throw tooLarge();
    return next
      .handle()
      .pipe(
        catchError((error: unknown) =>
          throwError(() => (error instanceof PayloadTooLargeException ? tooLarge() : error)),
        ),
      );
  }
}
