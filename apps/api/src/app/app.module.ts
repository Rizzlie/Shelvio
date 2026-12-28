import type { Writable } from 'node:stream';
import { DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import type { Config } from '@shelvio/api/config';
import { LoggerModule } from 'nestjs-pino';
import { APP_CONFIG } from './app-config';
import { AppController } from './app.controller';
import { catalogModule } from './catalog/catalog.wiring';
import { CLOCK, clockProvider } from './clock';
import { collectionsModule } from './collections/collections.wiring';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health/health.controller';
import { ContractValidationPipe } from './http/contract-validation.pipe';
import { OriginGuard } from './http/origin.guard';
import { ProblemDetailsFilter } from './http/problem-details.filter';
import { googleOidcProvider, identityModule } from './identity/identity.wiring';
import { DailyJobsRunner, dailyJobsProvider } from './jobs/daily-jobs';
import { loggerOptions } from './logging/logger-options';
import {
  ALLOWED_COVER_ORIGINS,
  coverOriginsProvider,
  lookupModule,
  METADATA_SOURCES,
  metadataSourcesProvider,
} from './lookup/lookup.wiring';
import { FILE_STORAGE, fileStorageProvider, mediaModule } from './media/media.wiring';

export interface AppModuleOptions {
  /** Receives the logs instead of stdout, so tests can capture them. */
  logDestination?: Writable;
  /**
   * Whether the daily jobs run while the app lives (default). Operator commands turn them off: a
   * one-off command shouldn't run the sweeps.
   */
  dailyJobs?: boolean;
}

@Module({})
export class AppModule {
  /** The API's composition root, built from the configuration validated at startup. */
  static register(
    config: Config,
    { logDestination, dailyJobs = true }: AppModuleOptions = {},
  ): DynamicModule {
    return {
      module: AppModule,
      global: true,
      imports: [
        LoggerModule.forRoot(loggerOptions(config, logDestination)),
        DatabaseModule,
        identityModule,
        collectionsModule,
        mediaModule,
        lookupModule,
        catalogModule,
      ],
      providers: [
        { provide: APP_CONFIG, useValue: config },
        clockProvider,
        googleOidcProvider,
        fileStorageProvider,
        metadataSourcesProvider,
        coverOriginsProvider,
        ...(dailyJobs ? [dailyJobsProvider, DailyJobsRunner] : []),
        { provide: APP_FILTER, useClass: ProblemDetailsFilter },
        { provide: APP_GUARD, useClass: OriginGuard },
        { provide: APP_PIPE, useClass: ContractValidationPipe },
      ],
      exports: [
        APP_CONFIG,
        CLOCK,
        googleOidcProvider.provide,
        FILE_STORAGE,
        METADATA_SOURCES,
        ALLOWED_COVER_ORIGINS,
      ],
      controllers: [AppController, HealthController],
    };
  }
}
