import { randomUUID } from 'node:crypto';
import { systemClock } from '@shelvio/api/clock';
import { images, users } from '@shelvio/api/db';
import { useTestDatabase } from '@shelvio/api/db/testing';
import { TooLarge, ValidationFailed } from '@shelvio/api/errors';
import type { Actor } from '@shelvio/api/identity/domain';
import { PHOTO_LIMITS, UploadedPhoto } from '@shelvio/shared/contracts';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { InMemoryFileStorage, InMemoryImageReferences } from '../testing';
import { Media } from './media';

const IMAGE_BASE_URL = 'https://img.example.test/';

/** A solid-colour picture encoded as `format`, made by sharp itself. */
function picture(width: number, height: number, format: 'jpeg' | 'png' | 'webp' = 'jpeg') {
  return sharp({ create: { width, height, channels: 3, background: '#b0413e' } }).toFormat(format);
}

describe('Media: photos', () => {
  const database = useTestDatabase();
  let storage: InMemoryFileStorage;
  let media: Media;

  beforeEach(() => {
    storage = new InMemoryFileStorage();
    media = new Media({
      db: database.db,
      storage,
      clock: systemClock,
      imageReferences: new InMemoryImageReferences(),
      imageBaseUrl: IMAGE_BASE_URL,
    });
  });

  let people = 0;
  /** A person with an account; Identity owns users, so the test writes the row itself. */
  async function person(): Promise<Actor> {
    const name = `person-${++people}`;
    const [row] = await database.db
      .insert(users)
      .values({ googleSub: `sub-${name}`, email: `${name}@example.test`, name })
      .returning({ id: users.id });
    return { userId: row.id };
  }

  /** The stored object behind a picture URL. */
  function stored(url: string) {
    const object = storage.objects.get(url.slice(IMAGE_BASE_URL.length));
    if (!object) throw new Error(`Nothing stored for ${url}`);
    return object;
  }

  async function failure(operation: Promise<unknown>): Promise<unknown> {
    return operation.then(
      () => undefined,
      (error: unknown) => error,
    );
  }

  describe('uploadPhoto', () => {
    it('stores a thumb of 480 px and a large variant of 1200 px on the longer side, as WebP', async () => {
      const actor = await person();
      const bytes = await picture(3000, 2000, 'png').toBuffer();

      const photo = UploadedPhoto.parse(await media.uploadPhoto(actor, bytes));

      expect(photo).toMatchObject({ width: 1200, height: 800 });
      for (const [url, width, height] of [
        [photo.thumbUrl, 480, 320],
        [photo.largeUrl, 1200, 800],
      ] as const) {
        const object = stored(url);
        expect(object.contentType).toBe('image/webp');
        expect(await sharp(object.bytes).metadata()).toMatchObject({
          format: 'webp',
          width,
          height,
        });
      }
      const [row] = await database.db.select().from(images).where(eq(images.id, photo.imageId));
      expect(row).toMatchObject({
        kind: 'photo',
        thumbWidth: 480,
        thumbHeight: 320,
        largeWidth: 1200,
        largeHeight: 800,
        createdByUserId: actor.userId,
      });
    });

    it.each(['jpeg', 'png', 'webp'] as const)(
      'accepts %s and never enlarges a small one',
      async (format) => {
        const actor = await person();

        const photo = await media.uploadPhoto(actor, await picture(300, 200, format).toBuffer());

        expect(photo).toMatchObject({ width: 300, height: 200 });
        expect(await sharp(stored(photo.thumbUrl).bytes).metadata()).toMatchObject({
          width: 300,
          height: 200,
        });
      },
    );

    it('applies the EXIF orientation and strips every metadata', async () => {
      const actor = await person();
      // Landscape pixels that a camera held upright marked as "rotate 90° clockwise".
      const bytes = await picture(400, 200)
        .withExif({ IFD0: { Make: 'Shelvio Camera', Model: 'Test' } })
        .withMetadata({ orientation: 6 })
        .toBuffer();
      expect(await sharp(bytes).metadata()).toMatchObject({
        orientation: 6,
        exif: expect.anything(),
      });

      const photo = await media.uploadPhoto(actor, bytes);

      expect(photo).toMatchObject({ width: 200, height: 400 });
      for (const url of [photo.thumbUrl, photo.largeUrl]) {
        const metadata = await sharp(stored(url).bytes).metadata();
        expect(metadata).toMatchObject({ width: 200, height: 400 });
        expect(metadata.orientation).toBeUndefined();
        expect(metadata.exif).toBeUndefined();
        expect(metadata.icc).toBeUndefined();
        expect(metadata.xmp).toBeUndefined();
      }
    });

    it('keys each variant with a fresh random value of at least 128 bits', async () => {
      const actor = await person();
      const bytes = await picture(300, 200).toBuffer();

      const photos = [await media.uploadPhoto(actor, bytes), await media.uploadPhoto(actor, bytes)];

      const keys = photos.flatMap(({ thumbUrl, largeUrl }) =>
        [thumbUrl, largeUrl].map((url) => url.slice(IMAGE_BASE_URL.length)),
      );
      expect(new Set(keys).size).toBe(4);
      for (const key of keys) expect(key).toMatch(/^[A-Za-z0-9_-]{22}\.webp$/);
      expect([...storage.objects.keys()].sort()).toEqual([...keys].sort());
    });

    it('refuses a file over 10 MB before looking at it', async () => {
      const actor = await person();

      const error = await failure(
        media.uploadPhoto(actor, new Uint8Array(PHOTO_LIMITS.maxBytes + 1)),
      );

      expect(error).toEqual(new TooLarge('image.tooLarge', { maxBytes: PHOTO_LIMITS.maxBytes }));
      expect(storage.objects.size).toBe(0);
    });

    it.each([
      ['a GIF', Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;', 'latin1')],
      ['text', Buffer.from('not a picture at all')],
      ['a broken JPEG', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46])],
    ])('refuses %s as an unsupported type', async (_, bytes) => {
      const actor = await person();

      const error = await failure(media.uploadPhoto(actor, bytes));

      expect(error).toEqual(new ValidationFailed('image.unsupportedType'));
      expect(storage.objects.size).toBe(0);
    });

    it('refuses an image over 40 megapixels', async () => {
      const actor = await person();
      const bytes = await picture(8000, 5001, 'png').toBuffer();

      const error = await failure(media.uploadPhoto(actor, bytes));

      expect(error).toEqual(
        new ValidationFailed('image.tooManyPixels', { maxPixels: PHOTO_LIMITS.maxPixels }),
      );
      expect(storage.objects.size).toBe(0);
    });
  });

  describe('assertOwnPhoto', () => {
    it("accepts the actor's own photo and refuses anyone else's or an unknown one", async () => {
      const actor = await person();
      const other = await person();
      const bytes = await picture(300, 200).toBuffer();
      const own = await media.uploadPhoto(actor, bytes);
      const theirs = await media.uploadPhoto(other, bytes);

      await media.assertOwnPhoto(actor, own.imageId);
      for (const imageId of [theirs.imageId, randomUUID()]) {
        expect(await failure(media.assertOwnPhoto(actor, imageId))).toEqual(
          new ValidationFailed('image.notLinkable', { imageId }),
        );
      }
    });
  });

  describe('pictures', () => {
    it('reads the pictures of the given images by id, skipping nulls and unknown ids', async () => {
      const actor = await person();
      const photo = await media.uploadPhoto(actor, await picture(300, 200).toBuffer());
      const { imageId, ...expected } = photo;

      const found = await media.pictures([imageId, null, randomUUID(), imageId]);

      expect([...found]).toEqual([[imageId, expected]]);
    });
  });
});
