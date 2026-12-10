import { DAY_MS } from '@shelvio/api/clock';
import { images } from '@shelvio/api/db';
import { and, asc, gt, inArray, lt } from 'drizzle-orm';
import type { Transaction } from './image-references';
import type { MediaDependencies } from './media';

export type OrphanImageSweepDependencies = Pick<
  MediaDependencies,
  'db' | 'storage' | 'clock' | 'imageReferences'
>;

/** What one sweep removed. */
export interface OrphanImageSweepResult {
  /** Image rows removed with their objects. */
  images: number;
  /** Objects removed that no image row held. */
  strayObjects: number;
}

/**
 * How long an image or object may wait for a link: an uploaded photo is linked when the item
 * form is saved, which is well within a day.
 */
export const ORPHAN_AGE_MS = DAY_MS;

/** How many images one transaction of the sweep looks at. */
export const SWEEP_BATCH_SIZE = 100;

/**
 * The orphan-image job (spec "Media"): first the images no item points at, then the stored
 * objects no image row holds (a row that failed to insert after its upload), both only once they
 * are older than {@link ORPHAN_AGE_MS}. Idempotent: an object that is already gone is no error, so
 * a run that failed halfway is finished by the next one.
 *
 * A failure (an object the bucket won't delete, the database going away) doesn't stop the rest:
 * the other images and the stray objects are still swept, and the failures are thrown together
 * at the end, so the job runner logs them and tries again later.
 */
export async function sweepOrphanImages(
  deps: OrphanImageSweepDependencies,
  batchSize = SWEEP_BATCH_SIZE,
): Promise<OrphanImageSweepResult> {
  const cutoff = new Date(deps.clock.now().getTime() - ORPHAN_AGE_MS);
  const failures: unknown[] = [];
  const result = {
    images: await removeUnreferencedImages(deps, cutoff, batchSize, failures),
    strayObjects: await removeStrayObjects(deps, cutoff, failures),
  };
  if (failures.length) {
    const first = (failures[0] as Error | undefined)?.message;
    throw new AggregateError(
      failures,
      `Orphan-image sweep: ${failures.length} failure(s), the first: ${first}`,
    );
  }
  return result;
}

/**
 * Removes the images created before `cutoff` that no item points at, {@link SWEEP_BATCH_SIZE} at a
 * time in id order, one transaction per batch. A batch that fails as a whole (the database) ends
 * this pass; its failure is recorded.
 */
async function removeUnreferencedImages(
  deps: OrphanImageSweepDependencies,
  cutoff: Date,
  batchSize: number,
  failures: unknown[],
): Promise<number> {
  let removed = 0;
  let after: string | undefined;
  try {
    for (;;) {
      const batch = await deps.db.transaction((tx) =>
        sweepBatch(deps, tx, { cutoff, after, batchSize }, failures),
      );
      removed += batch.removed;
      if (batch.lastId === undefined) return removed;
      after = batch.lastId;
    }
  } catch (error) {
    failures.push(error);
    return removed;
  }
}

/**
 * One batch: the next images by id created before `cutoff`, of which those no item points at are
 * locked (`FOR UPDATE`, skipping rows locked elsewhere). The lock conflicts with the key-share lock
 * Postgres takes on an image while an item is pointed at it, so no link can start once it is
 * held; the references are then read again in a fresh statement, which sees every link committed
 * before the lock, and only images still unreferenced lose their objects and then their rows. An
 * image whose objects can't be deleted keeps its row (the failure is recorded) and is tried again
 * on the next run; the rest of the batch goes on.
 */
async function sweepBatch(
  { storage, imageReferences }: OrphanImageSweepDependencies,
  tx: Transaction,
  page: { cutoff: Date; after: string | undefined; batchSize: number },
  failures: unknown[],
): Promise<{ removed: number; lastId: string | undefined }> {
  const ids = (
    await tx
      .select({ id: images.id })
      .from(images)
      .where(
        and(
          lt(images.createdAt, page.cutoff),
          page.after === undefined ? undefined : gt(images.id, page.after),
        ),
      )
      .orderBy(asc(images.id))
      .limit(page.batchSize)
  ).map((row) => row.id);
  const lastId = ids.at(-1);
  const candidates = await unreferenced(imageReferences, ids, tx);
  if (!candidates.length) return { removed: 0, lastId };

  const locked = await tx
    .select({ id: images.id, thumbKey: images.thumbKey, largeKey: images.largeKey })
    .from(images)
    .where(inArray(images.id, candidates))
    .for('update', { skipLocked: true });
  const stillUnreferenced = new Set(
    await unreferenced(
      imageReferences,
      locked.map((row) => row.id),
      tx,
    ),
  );

  const objectsGone: string[] = [];
  for (const orphan of locked.filter((row) => stillUnreferenced.has(row.id))) {
    try {
      // One at a time: a daily job has no hurry, and the bucket isn't hammered.
      await storage.delete(orphan.thumbKey);
      await storage.delete(orphan.largeKey);
      objectsGone.push(orphan.id);
    } catch (error) {
      failures.push(error);
    }
  }
  if (objectsGone.length) await tx.delete(images).where(inArray(images.id, objectsGone));
  return { removed: objectsGone.length, lastId };
}

/** Those of `ids` no item points at, by Catalog's reckoning. */
async function unreferenced(
  imageReferences: OrphanImageSweepDependencies['imageReferences'],
  ids: readonly string[],
  tx: Transaction,
): Promise<string[]> {
  if (!ids.length) return [];
  const referenced = await imageReferences.referencedAmong(ids, tx);
  return ids.filter((id) => !referenced.has(id));
}

/**
 * Removes the objects stored before `cutoff` whose key no image row holds. Each object that
 * can't be deleted is recorded and the rest go on.
 */
async function removeStrayObjects(
  { db, storage }: OrphanImageSweepDependencies,
  cutoff: Date,
  failures: unknown[],
): Promise<number> {
  let removed = 0;
  try {
    const listed = await storage.list(cutoff);
    if (!listed.length) return 0;
    const rows = await db
      .select({ thumbKey: images.thumbKey, largeKey: images.largeKey })
      .from(images);
    const held = new Set(rows.flatMap((row) => [row.thumbKey, row.largeKey]));
    for (const key of listed.filter((listedKey) => !held.has(listedKey))) {
      try {
        await storage.delete(key);
        removed++;
      } catch (error) {
        failures.push(error);
      }
    }
  } catch (error) {
    failures.push(error);
  }
  return removed;
}
