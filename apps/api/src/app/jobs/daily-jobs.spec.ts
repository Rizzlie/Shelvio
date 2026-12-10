import { FakeClock } from '@shelvio/api/clock/testing';
import { collections, images, items, jobRuns, sessions, users } from '@shelvio/api/db';
import { useTestDatabase } from '@shelvio/api/db/testing';
import { InMemoryFileStorage } from '@shelvio/api/media/domain/testing';
import { eq } from 'drizzle-orm';
import { startTestApp, testConfig } from '../../testing/test-app';
import { CLOCK } from '../clock';
import { FILE_STORAGE } from '../media/media.wiring';

const DAY_MS = 24 * 60 * 60_000;

describe('the daily jobs', () => {
  const database = useTestDatabase();

  it('sweep expired sessions when the API starts, keeping live ones', async () => {
    const clock = new FakeClock();
    const [user] = await database.db
      .insert(users)
      .values({ googleSub: 'sub-sweep', email: 'sweep@example.test' })
      .returning();
    const session = (tokenHash: string, expiresInMs: number) => ({
      userId: user.id,
      tokenHash,
      expiresAt: new Date(clock.now().getTime() + expiresInMs),
      lastRefreshedAt: new Date(clock.now().getTime() - DAY_MS),
    });
    await database.db
      .insert(sessions)
      .values([session('expired', -1), session('live', 29 * DAY_MS)]);

    const api = await startTestApp(testConfig({ DATABASE_URL: database.url }), {
      providers: [{ provide: CLOCK, useValue: clock }],
    });
    try {
      await vi.waitFor(async () => {
        const [run] = await database.db
          .select()
          .from(jobRuns)
          .where(eq(jobRuns.jobName, 'identity.sweepExpiredSessions'));
        expect(run).toEqual({ jobName: 'identity.sweepExpiredSessions', lastRunAt: clock.now() });
      });
      // Shutting down waits for the run in progress, so the sweep has finished after this.
    } finally {
      await api.app.close();
    }

    const left = await database.db
      .select({ tokenHash: sessions.tokenHash })
      .from(sessions)
      .where(eq(sessions.userId, user.id));
    expect(left).toEqual([{ tokenHash: 'live' }]);
  });

  it("sweep orphan images and stray objects when the API starts, keeping a deleted item's photo", async () => {
    // Starts later than the other test's clock, so every job is due again in this database.
    const clock = new FakeClock('2026-11-25T12:00:00Z');
    const storage = new InMemoryFileStorage(clock);
    const image = (name: string) => ({
      kind: 'photo' as const,
      thumbKey: `${name}-thumb.webp`,
      thumbWidth: 480,
      thumbHeight: 320,
      largeKey: `${name}-large.webp`,
      largeWidth: 1200,
      largeHeight: 800,
      createdAt: new Date(clock.now().getTime() - 2 * DAY_MS),
    });
    const [orphan, kept] = await database.db
      .insert(images)
      .values([image('orphan'), image('kept')])
      .returning({ id: images.id });
    // Catalog's rows, written directly: a soft-deleted item still holds its photo (ADR-0003).
    const [user] = await database.db
      .insert(users)
      .values({ googleSub: 'sub-images', email: 'images@example.test' })
      .returning();
    const [collection] = await database.db
      .insert(collections)
      .values({ ownerUserId: user.id, name: 'Dom' })
      .returning();
    await database.db.insert(items).values({
      collectionId: collection.id,
      itemType: 'book',
      title: 'Lalka',
      ownershipStatus: 'owned',
      photoImageId: kept.id,
      searchText: 'lalka',
      createdByUserId: user.id,
      updatedByUserId: user.id,
      deletedAt: clock.now(),
      deletedByUserId: user.id,
    });
    const keys = ['orphan-thumb.webp', 'orphan-large.webp', 'kept-thumb.webp', 'kept-large.webp'];
    for (const key of [...keys, 'stray.webp']) {
      await storage.put(key, new Uint8Array([1]), 'image/webp');
    }
    clock.advance(2 * DAY_MS);

    const api = await startTestApp(testConfig({ DATABASE_URL: database.url }), {
      providers: [
        { provide: CLOCK, useValue: clock },
        { provide: FILE_STORAGE, useValue: storage },
      ],
    });
    try {
      await vi.waitFor(async () => {
        const [run] = await database.db
          .select()
          .from(jobRuns)
          .where(eq(jobRuns.jobName, 'media.sweepOrphanImages'));
        expect(run).toEqual({ jobName: 'media.sweepOrphanImages', lastRunAt: clock.now() });
      });
    } finally {
      await api.app.close();
    }

    const left = await database.db.select({ id: images.id }).from(images);
    expect(left).toEqual([{ id: kept.id }]);
    expect(left).not.toContainEqual({ id: orphan.id });
    expect([...storage.objects.keys()].sort()).toEqual(['kept-large.webp', 'kept-thumb.webp']);
  });
});
