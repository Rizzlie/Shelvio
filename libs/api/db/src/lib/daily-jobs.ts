import type { Clock } from '@shelvio/api/clock';
import { and, eq, lte } from 'drizzle-orm';
import type { Database } from './database';
import { jobRuns } from './schema';

/**
 * A periodic job, run at most once a day (spec "Persistence, migrations and periodic jobs").
 * `run` must be idempotent: a run that fails is tried again on a later tick.
 */
export interface DailyJob {
  /** Unique and stable: the key of the job's "last run" row in `job_runs`. */
  readonly name: string;
  run(): Promise<void>;
}

/** Where the runner reports what it did; never given job data. */
export interface DailyJobsLogger {
  log(message: string): void;
  error(message: string): void;
}

export interface DailyJobsDependencies {
  db: Database;
  jobs: readonly DailyJob[];
  clock: Clock;
  logger: DailyJobsLogger;
}

const DAY_MS = 24 * 60 * 60_000;

/** How often a running process looks for due jobs. */
export const DAILY_JOBS_INTERVAL_MS = DAY_MS;

/**
 * A job is due when its last run started at least a day ago. The five minutes' slack keeps a tick
 * that fires a little early (timer or clock drift) from just missing the job and leaving it for
 * another whole day.
 */
const DUE_AFTER_MS = DAY_MS - 5 * 60_000;

/**
 * Runs every job that is due, one after another. A job is claimed before it runs by moving its
 * "last run" row to now, in one statement that succeeds only if the job is due, so across restarts
 * and several instances each job runs at most once a day. A job that throws is logged and its
 * claim released, so the next tick (or the next process to start) tries again; the other jobs
 * still run.
 */
export async function runDueDailyJobs({
  db,
  jobs,
  clock,
  logger,
}: DailyJobsDependencies): Promise<void> {
  for (const job of jobs) {
    const startedAt = clock.now();
    if (!(await claim(db, job.name, startedAt))) continue;
    try {
      await job.run();
      logger.log(`Daily job ${job.name} finished`);
    } catch (error) {
      // Only the message: driver errors may carry connection details.
      logger.error(`Daily job ${job.name} failed: ${(error as Error).message}`);
      await release(db, job.name, startedAt);
    }
  }
}

/** Stops the runner and waits for a run in progress to finish. */
export type StopDailyJobs = () => Promise<void>;

/**
 * Starts the in-process runner: runs the due jobs now and then every
 * {@link DAILY_JOBS_INTERVAL_MS} while the process lives. A tick that fails (the database is down)
 * is logged and the next one tries again. Call the returned function on shutdown, before the
 * database pool closes.
 */
export function startDailyJobs(dependencies: DailyJobsDependencies): StopDailyJobs {
  let running: Promise<void> = Promise.resolve();
  const tick = () => {
    running = running
      .then(() => runDueDailyJobs(dependencies))
      .catch((error: unknown) =>
        dependencies.logger.error(`Daily jobs could not run: ${(error as Error).message}`),
      );
  };
  tick();
  // Doesn't keep the process alive on its own.
  const timer = setInterval(tick, DAILY_JOBS_INTERVAL_MS).unref();
  return async () => {
    clearInterval(timer);
    await running;
  };
}

/** Moves the job's last run to `now` if it is due (or never ran); whether this caller won it. */
async function claim(db: Database, jobName: string, now: Date): Promise<boolean> {
  const claimed = await db
    .insert(jobRuns)
    .values({ jobName, lastRunAt: now })
    .onConflictDoUpdate({
      target: jobRuns.jobName,
      set: { lastRunAt: now },
      setWhere: lte(jobRuns.lastRunAt, new Date(now.getTime() - DUE_AFTER_MS)),
    })
    .returning({ jobName: jobRuns.jobName });
  return claimed.length > 0;
}

/**
 * Gives a failed run's claim back, so the job is due again. Only this run's own claim: if another
 * instance has claimed the job since, its row stays.
 */
async function release(db: Database, jobName: string, claimedAt: Date): Promise<void> {
  await db
    .delete(jobRuns)
    .where(and(eq(jobRuns.jobName, jobName), eq(jobRuns.lastRunAt, claimedAt)));
}
