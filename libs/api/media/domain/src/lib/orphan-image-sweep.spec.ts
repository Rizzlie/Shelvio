import { FakeClock } from '@shelvio/api/clock/testing';
import { images, users } from '@shelvio/api/db';
import { useTestDatabase } from '@shelvio/api/db/testing';
import type { Actor } from '@shelvio/api/identity/domain';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { InMemoryFileStorage, InMemoryImageReferences } from '../testing';
import type { ImageReferences } from './image-references';
import { Media } from './media';
import { sweepOrphanImages } from './orphan-image-sweep';

const HOUR_MS = 60 * 60_000;
const IMAGE_BASE_URL = 'https://img.example.test';

describe('Media: sweepOrphanImages', () => {
  const database = useTestDatabase();
  // Image rows are stamped by the database clock, so the fake clock starts at the real time and
  // only moves forward from there.
  let clock: FakeClock;
  let storage: InMemoryFileStorage;
  let references: InMemoryImageReferences;
  let media: Media;

  beforeEach(async () => {
    // Each test sees only its own images.
    await database.db.delete(images);
    clock = new FakeClock(new Date());
    storage = new InMemoryFileStorage(clock);
    references = new InMemoryImageReferences();
    media = new Media({
      db: database.db,
      storage,
      clock,
      imageReferences: references,
      isCoverUrl: () => false,
      imageBaseUrl: IMAGE_BASE_URL,
    });
  });

  let people = 0;
  /** A person with an account; Identity owns users, so the test writes the row itself. */
  async function person(): Promise<Actor> {
    const name = `sweeper-${++people}`;
    const [row] = await database.db
      .insert(users)
      .values({ googleSub: `sub-${name}`, email: `${name}@example.test`, name })
      .returning({ id: users.id });
    return { userId: row.id };
  }

  const bytes = () =>
    sharp({ create: { width: 300, height: 200, channels: 3, background: '#3e6bb0' } })
      .png()
      .toBuffer();

  /** An uploaded photo: its image id and the keys of its two objects. */
  async function photo(actor: Actor) {
    const { imageId, thumbUrl, largeUrl } = await media.uploadPhoto(actor, await bytes());
    const keys = [thumbUrl, largeUrl].map((url) => url.slice(IMAGE_BASE_URL.length + 1));
    return { imageId, keys };
  }

  async function imageExists(imageId: string): Promise<boolean> {
    const rows = await database.db.select().from(images).where(eq(images.id, imageId));
    return rows.length > 0;
  }

  const stored = (keys: readonly string[]) => keys.filter((key) => storage.objects.has(key));

  it('keeps an unlinked photo for 24 hours and removes its objects and row after', async () => {
    const unlinked = await photo(await person());

    clock.advance(23 * HOUR_MS);
    await media.sweepOrphanImages();

    expect(await imageExists(unlinked.imageId)).toBe(true);
    expect(stored(unlinked.keys)).toEqual(unlinked.keys);

    clock.advance(2 * HOUR_MS);
    await media.sweepOrphanImages();

    expect(await imageExists(unlinked.imageId)).toBe(false);
    expect(stored(unlinked.keys)).toEqual([]);
  });

  it('removes a replaced photo and keeps the one that replaced it', async () => {
    const actor = await person();
    const replaced = await photo(actor);
    const current = await photo(actor);
    references.referenced.add(replaced.imageId);
    references.referenced.delete(replaced.imageId);
    references.referenced.add(current.imageId);

    clock.advance(25 * HOUR_MS);
    await media.sweepOrphanImages();

    expect(await imageExists(replaced.imageId)).toBe(false);
    expect(stored(replaced.keys)).toEqual([]);
    expect(await imageExists(current.imageId)).toBe(true);
    expect(stored(current.keys)).toEqual(current.keys);
  });

  it('keeps every image Catalog reports as pointed at, however old', async () => {
    // Catalog counts covers, photos and the items of soft-deleted items and collections.
    const actor = await person();
    const linked = [await photo(actor), await photo(actor)];
    for (const { imageId } of linked) references.referenced.add(imageId);

    clock.advance(30 * 24 * HOUR_MS);
    await media.sweepOrphanImages();

    for (const kept of linked) {
      expect(await imageExists(kept.imageId)).toBe(true);
      expect(stored(kept.keys)).toEqual(kept.keys);
    }
  });

  it('keeps an image linked after it was found unreferenced but before it was locked', async () => {
    const linkedMeanwhile = await photo(await person());
    let asked = 0;
    // The first answer is the candidates' snapshot; the link commits before the second.
    const racing: ImageReferences = {
      referencedAmong: async (ids) => new Set(++asked === 1 ? [] : ids),
    };
    clock.advance(25 * HOUR_MS);

    const result = await sweepOrphanImages({
      db: database.db,
      storage,
      clock,
      imageReferences: racing,
      isCoverUrl: () => false,
    });

    expect(result.images).toBe(0);
    expect(await imageExists(linkedMeanwhile.imageId)).toBe(true);
    expect(stored(linkedMeanwhile.keys)).toEqual(linkedMeanwhile.keys);
  });

  it('removes a stored object no image holds once it is 24 hours old', async () => {
    const linked = await photo(await person());
    references.referenced.add(linked.imageId);
    await storage.put('stray.webp', new Uint8Array([1, 2, 3]), 'image/webp');

    clock.advance(23 * HOUR_MS);
    await media.sweepOrphanImages();
    expect(storage.objects.has('stray.webp')).toBe(true);

    clock.advance(2 * HOUR_MS);
    await media.sweepOrphanImages();

    expect(storage.objects.has('stray.webp')).toBe(false);
    expect(stored(linked.keys)).toEqual(linked.keys);
  });

  it('can run again with nothing left to do, and reports what it removed', async () => {
    await photo(await person());
    await storage.put('stray.webp', new Uint8Array([1]), 'image/webp');
    clock.advance(25 * HOUR_MS);

    const first = await media.sweepOrphanImages();
    const again = await media.sweepOrphanImages();

    expect(first).toEqual({ images: 1, strayObjects: 1 });
    expect(again).toEqual({ images: 0, strayObjects: 0 });
  });

  it('finishes an earlier run that removed some objects but no rows', async () => {
    const halfSwept = await photo(await person());
    await storage.delete(halfSwept.keys[0]);
    clock.advance(25 * HOUR_MS);

    await media.sweepOrphanImages();

    expect(await imageExists(halfSwept.imageId)).toBe(false);
    expect(stored(halfSwept.keys)).toEqual([]);
  });

  it('goes through the images in batches', async () => {
    const actor = await person();
    const orphans = [await photo(actor), await photo(actor), await photo(actor)];
    const linked = await photo(actor);
    references.referenced.add(linked.imageId);
    clock.advance(25 * HOUR_MS);

    const result = await sweepOrphanImages(
      { db: database.db, storage, clock, imageReferences: references },
      1,
    );

    expect(result.images).toBe(3);
    for (const orphan of orphans) expect(await imageExists(orphan.imageId)).toBe(false);
    expect(await imageExists(linked.imageId)).toBe(true);
  });

  it('sweeps the other orphans and stray objects past an object that cannot be deleted, then fails', async () => {
    const actor = await person();
    const stuck = await photo(actor);
    const other = await photo(actor);
    await storage.put('stray.webp', new Uint8Array([1]), 'image/webp');
    const refusing = Object.assign(Object.create(storage) as InMemoryFileStorage, {
      delete: async (key: string) => {
        if (key === stuck.keys[1]) throw new Error('The bucket refused');
        await storage.delete(key);
      },
    });
    clock.advance(25 * HOUR_MS);

    const run = sweepOrphanImages({
      db: database.db,
      storage: refusing,
      clock,
      imageReferences: references,
      isCoverUrl: () => false,
    });

    await expect(run).rejects.toThrow(
      'Orphan-image sweep: 1 failure(s), the first: The bucket refused',
    );
    expect(await imageExists(stuck.imageId)).toBe(true);
    expect(await imageExists(other.imageId)).toBe(false);
    expect(stored(other.keys)).toEqual([]);
    expect(storage.objects.has('stray.webp')).toBe(false);
    // The stuck image's remaining object is still held by its row, so it isn't a stray.
    expect(stored(stuck.keys)).toEqual([stuck.keys[1]]);
  });
});
