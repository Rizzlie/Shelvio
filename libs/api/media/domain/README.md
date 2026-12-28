# api-media-domain

`@shelvio/api/media/domain` (`scope:api`, `type:domain`): the Media module's domain operations (ADR-0001). Covers and photos, stored as WebP variants behind unguessable public URLs (ADR-0005). Plain TypeScript with Drizzle persistence inside and no Nest imports; the REST adapter is in `@shelvio/api/media/feature`.

Media owns the `images` table in `@shelvio/api/db` and the files in the bucket. Catalog links images to items (`items.cover_image_id`, `items.photo_image_id`) and asks Media for their URLs.

## Operations

`new Media({ db, storage, clock, imageReferences, isCoverUrl, imageBaseUrl })`. `clock` decides when an unlinked image is old enough for the orphan sweep; `imageReferences` is Catalog's answer to which images items point at (see "Orphan-image sweep"); `isCoverUrl` says which URLs covers may be fetched from, which the app answers with Metadata Lookup's cover origins.

- `uploadPhoto(actor, bytes)` → `UploadedPhoto` (`{ imageId, thumbUrl, largeUrl, width, height }`). Any signed-in person may upload; the photo belongs to no item until Catalog links it. In order, it refuses:
  - a file over `PHOTO_LIMITS.maxBytes` (10 MB): `TooLarge('image.tooLarge', { maxBytes })`, before reading it;
  - a file whose first bytes aren't a JPEG, PNG or WebP signature, whatever its name or declared type, and one sharp can't decode: `ValidationFailed('image.unsupportedType')`;
  - an image over `PHOTO_LIMITS.maxPixels` (40 MP), read from its header before decoding its pixels: `ValidationFailed('image.tooManyPixels', { maxPixels })`.

  Then it turns the image upright from its EXIF orientation and writes two WebP variants with `sharp`: `thumb`, 480 px on the longer side, and `large`, 1200 px (`IMAGE_VARIANT_SIZES`; a smaller image is not enlarged). sharp keeps no metadata unless asked, so EXIF (GPS included), ICC and XMP are gone. Each variant gets a fresh random key (128 bits, base64url, `.webp`), never a UUIDv7 and never reused. The original is not kept. The `images` row records the kind (`photo`), both keys and sizes, and the uploader.

- `storeCoverFromUrl(url)` → the new image's id. Copies a source's cover (ADR-0004), made into variants like a photo, as a `cover` image nobody uploaded, so nobody can link it as a photo. The file is fetched once (`cover-download.ts`): within 10 s, at most 10 MB read and 5 redirects followed, each URL checked by `isCoverUrl` before it is requested, so no source can point the server elsewhere (SSRF). Any failure throws; Catalog then saves the item without a cover.
- `assertOwnPhoto(actor, imageId)`. `ValidationFailed('image.notLinkable', { imageId })` unless the image is a photo the actor uploaded. Whether another item has it is Catalog's to check.
- `pictures(ids)` → `Map<imageId, Picture>`. The URLs (`IMAGE_BASE_URL` + key) and the `large` variant's size of the given images; `null`s and unknown ids are left out.
- `sweepOrphanImages()` → `{ images, strayObjects }`. The daily orphan-image job; see below.

## Orphan-image sweep

Photos that were never linked, or were replaced or removed, and the files of hard-deleted collections (account deletion) go after a day (`ORPHAN_AGE_MS`, by the clock). Two passes:

1. **Images no item points at**, created more than a day ago, 100 at a time in id order (`SWEEP_BATCH_SIZE`), one transaction per batch. Which images are pointed at is Catalog's to say, through the `ImageReferences` port Media owns (Catalog depends on Media, so it can't be the other way round); the app wires `catalogImageReferences` from `@shelvio/api/catalog/domain`, which counts covers and photos of every item, soft-deleted items and items of soft-deleted collections included (ADR-0003). The unreferenced images of a batch are locked `FOR UPDATE SKIP LOCKED`, which conflicts with the key-share lock Postgres takes while an item is pointed at an image, so no link can start once they are held; the references are then read again in a fresh statement, which sees any link committed before the lock. Only images still unreferenced lose their two objects, then their rows. A link that waited on the lock fails on the foreign key, which Catalog reports as `image.notLinkable`.
2. **Stray objects**: objects listed by `FileStorage.list` as written more than a day ago whose key no `images` row holds (a row that failed to insert after its upload).

An object that is already gone is no error, so a run that stopped halfway is finished by the next one. An object the bucket won't delete keeps its image row and is tried again next run; the other images and the stray objects are still swept, and the failures are thrown together at the end (`AggregateError`) so the job runner logs them and releases the job.

## File storage

`FileStorage` is the seam (`put(key, bytes, contentType)`, `delete(key)`, `list(olderThan)`), with two adapters:

- `S3FileStorage({ endpoint, region, accessKeyId, secretAccessKey, bucket })`: the S3 API over `fetch`, path-style and signed with AWS Signature V4 (`aws4fetch`). Cloudflare R2 in production, MinIO locally and in e2e. Every object is written with `Cache-Control: public, max-age=31536000, immutable`. `list` pages through ListObjectsV2 and reads its XML with regular expressions; an entry without a key or a readable `LastModified` is left out.
- `InMemoryFileStorage(clock?)` from `@shelvio/api/media/domain/testing`: a map, for tests. Each object is stamped with `clock.now()` (default the system clock) when written, which `list` compares; pass a `FakeClock` to age objects. Import it from spec files only.

`list(olderThan)` returns the keys of every object in the **whole bucket** written before `olderThan`. That is safe for the orphan sweep only because the bucket holds nothing but Media's image variants (ADR-0005); never put anything else in it.

`createPublicBucket(options)` creates the bucket with public read if it is missing. It is for MinIO in the e2e stack only; R2's bucket is set up by hand and served through Cloudflare.

## Tests

`media.spec.ts` runs the operations against a real Postgres (Testcontainers) with the in-memory storage, on images made by sharp in the test: variant sizes, the three types, orientation and metadata, fresh keys and every refusal; covers come from a server on loopback. `orphan-image-sweep.spec.ts` runs the sweep the same way, with a fake clock and `InMemoryImageReferences` (from `@shelvio/api/media/domain/testing`) standing in for Catalog; Catalog's own spec covers `catalogImageReferences`. `s3-file-storage.spec.ts` runs the S3 adapter against a MinIO container (the image `compose.yaml` pins). Run `nx test api-media-domain` with Docker running.
