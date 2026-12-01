import { randomUUID } from 'node:crypto';
import { FakeClock } from '@shelvio/api/clock/testing';
import { Pool } from 'pg';
import { UNREACHABLE_DATABASE_URL } from '../testing/postgres-container';
import { useTestDatabase } from '../testing/test-database';
import {
  DAILY_JOBS_INTERVAL_MS,
  type DailyJob,
  type DailyJobsLogger,
  runDueDailyJobs,
  startDailyJobs,
} from './daily-jobs';
import { createDatabase } from './database';

const HOUR = 60 * 60_000;

/** A job that counts its runs and fails while the test says so. Each has its own name. */
class CountingJob implements DailyJob {
  readonly name = `test-job-${randomUUID()}`;
  runs = 0;
  failing = false;
  async run(): Promise<void> {
    this.runs += 1;
    if (this.failing) throw new Error('the job broke');
  }
}

class RecordingLogger implements DailyJobsLogger {
  readonly errors: string[] = [];
  log(): void {
    // nothing to check
  }
  error(message: string): void {
    this.errors.push(message);
  }
}

describe('daily jobs', () => {
  const database = useTestDatabase();

  /**
   * One API process's runner. Each call stands for a fresh process: all it shares with earlier
   * ones is the database.
   */
  const processRuns = (jobs: DailyJob[], clock: FakeClock, logger = new RecordingLogger()) =>
    runDueDailyJobs({ db: database.db, jobs, clock, logger });

  it('runs a job that never ran', async () => {
    const job = new CountingJob();

    await processRuns([job], new FakeClock());

    expect(job.runs).toBe(1);
  });

  it('runs a job at most once a day across restarts', async () => {
    const clock = new FakeClock();
    const job = new CountingJob();
    await processRuns([job], clock);

    clock.advance(1);
    await processRuns([job], clock);
    clock.advance(12 * HOUR);
    await processRuns([job], clock);
    expect(job.runs).toBe(1);

    clock.advance(12 * HOUR);
    await processRuns([job], clock);
    expect(job.runs).toBe(2);
  });

  it('runs a job once when several instances start at the same time', async () => {
    const clock = new FakeClock();
    const job = new CountingJob();

    await Promise.all([1, 2, 3, 4].map(() => processRuns([job], clock)));

    expect(job.runs).toBe(1);
  });

  it('keeps each job on its own schedule', async () => {
    const clock = new FakeClock();
    const daily = new CountingJob();
    await processRuns([daily], clock);
    clock.advance(HOUR);
    const added = new CountingJob();

    await processRuns([daily, added], clock);

    expect({ daily: daily.runs, added: added.runs }).toEqual({ daily: 1, added: 1 });
  });

  it('logs a failed job, still runs the others, and tries the failed one again on the next run', async () => {
    const clock = new FakeClock();
    const broken = new CountingJob();
    broken.failing = true;
    const healthy = new CountingJob();
    const logger = new RecordingLogger();

    await processRuns([broken, healthy], clock, logger);

    expect(healthy.runs).toBe(1);
    expect(logger.errors).toEqual([expect.stringContaining(broken.name)]);
    broken.failing = false;
    clock.advance(HOUR);
    await processRuns([broken, healthy], clock, logger);
    expect({ broken: broken.runs, healthy: healthy.runs }).toEqual({ broken: 2, healthy: 1 });
  });

  describe('startDailyJobs', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('runs the due jobs at startup and again every 24 hours until stopped', async () => {
      const clock = new FakeClock();
      const job = new CountingJob();
      const stop = startDailyJobs({
        db: database.db,
        jobs: [job],
        clock,
        logger: new RecordingLogger(),
      });

      await vi.waitFor(() => expect(job.runs).toBe(1));
      clock.advance(DAILY_JOBS_INTERVAL_MS);
      await vi.advanceTimersByTimeAsync(DAILY_JOBS_INTERVAL_MS);
      await vi.waitFor(() => expect(job.runs).toBe(2));

      await stop();
      clock.advance(DAILY_JOBS_INTERVAL_MS);
      await vi.advanceTimersByTimeAsync(DAILY_JOBS_INTERVAL_MS);
      expect(job.runs).toBe(2);
    });

    it('waits for a run in progress when stopped', async () => {
      const job = new CountingJob();

      const stop = startDailyJobs({
        db: database.db,
        jobs: [job],
        clock: new FakeClock(),
        logger: new RecordingLogger(),
      });
      await stop();

      expect(job.runs).toBe(1);
    });

    it('logs a run that cannot reach the database instead of crashing the process', async () => {
      const logger = new RecordingLogger();
      const job = new CountingJob();
      const pool = new Pool({ connectionString: UNREACHABLE_DATABASE_URL });

      const stop = startDailyJobs({
        db: createDatabase(pool),
        jobs: [job],
        clock: new FakeClock(),
        logger,
      });
      await stop();
      await pool.end();

      expect(job.runs).toBe(0);
      expect(logger.errors).toEqual([expect.stringContaining('Daily jobs could not run')]);
    });
  });
});
