import {
  BeforeApplicationShutdown,
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import type { Clock } from '@shelvio/api/clock';
import { createDatabase, type DailyJob, startDailyJobs, type StopDailyJobs } from '@shelvio/api/db';
import { Identity } from '@shelvio/api/identity/domain';
import { Media } from '@shelvio/api/media/domain';
import type { Pool } from 'pg';
import { CLOCK } from '../clock';
import { DATABASE_POOL } from '../database/database.module';

/** Injection token for the list of every daily job. */
export const DAILY_JOBS = Symbol('DAILY_JOBS');

/**
 * Every periodic job the API runs: register one by adding it here with a unique, stable name
 * (the key of its "last run" row). `mvp-catalog` adds the orphan-creator cleanup.
 */
export const dailyJobsProvider = {
  provide: DAILY_JOBS,
  inject: [Identity, Media],
  useFactory: (identity: Identity, media: Media): DailyJob[] => [
    {
      name: 'identity.sweepExpiredSessions',
      run: async () => {
        await identity.sweepExpiredSessions();
      },
    },
    {
      name: 'media.sweepOrphanImages',
      run: async () => {
        await media.sweepOrphanImages();
      },
    },
  ],
};

/**
 * Runs the daily jobs in-process: once the app has started (after the migrations) and every 24 h
 * while it lives. Stops before the database pool closes, letting a run in progress finish.
 */
@Injectable()
export class DailyJobsRunner implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private stop?: StopDailyJobs;

  constructor(
    @Inject(DATABASE_POOL) private readonly pool: Pool,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(DAILY_JOBS) private readonly jobs: DailyJob[],
  ) {}

  onApplicationBootstrap(): void {
    this.stop = startDailyJobs({
      db: createDatabase(this.pool),
      jobs: this.jobs,
      clock: this.clock,
      logger: new Logger('DailyJobs'),
    });
  }

  async beforeApplicationShutdown(): Promise<void> {
    await this.stop?.();
  }
}
