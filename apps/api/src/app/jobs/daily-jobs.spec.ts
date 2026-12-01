import { FakeClock } from '@shelvio/api/clock/testing';
import { jobRuns, sessions, users } from '@shelvio/api/db';
import { useTestDatabase } from '@shelvio/api/db/testing';
import { eq } from 'drizzle-orm';
import { startTestApp, testConfig } from '../../testing/test-app';
import { CLOCK } from '../clock';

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
});
