# api-media-feature

`@shelvio/api/media/feature` (`scope:api`, `type:feature`): the Media module's Nest module and its thin controller over `@shelvio/api/media/domain`.

`MediaModule.forRootAsync({ imports, useFactory })` takes the database, the file storage and `IMAGE_BASE_URL`, and exports `Media` for Catalog. The API app wires it in `apps/api/src/app/media/media.wiring.ts`, where the file storage is the `FILE_STORAGE` provider (`S3FileStorage` from the `S3_*` variables; HTTP tests replace it with `InMemoryFileStorage`). The route sits behind `SessionGuard`.

## Routes (under `/api`, behind `SessionGuard`)

| Route                 | What it does                                                                                                     |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `POST /images/photos` | Uploads one photo, `multipart/form-data` with the file in the `file` field. 201 `UploadedPhoto`, on no item yet. |

Link the answer's `imageId` as `photoImageId` when creating an item, or with `PUT /items/{id}/photo` (Catalog).

A file over 10 MB is 413 `image.tooLarge` and never buffered whole: `PhotoUploadInterceptor` refuses a declared `Content-Length` over the limit before reading the body, and the parser's `fileSize` limit stops a body without one as soon as it passes the limit. A file that isn't a JPEG, PNG or WebP image (by its first bytes) is 400 `image.unsupportedType`, one over 40 MP 400 `image.tooManyPixels`, and a body without a file 400 `common.invalid` (`field: file`). Without a session it is 401 before the body is read.

The HTTP behaviour is tested in the API app (`apps/api/src/app/media/photos.spec.ts`), on an in-process Nest app with a real Postgres and the in-memory storage.
