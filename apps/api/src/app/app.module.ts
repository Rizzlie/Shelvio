import type { Writable } from 'node:stream';
import { DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import type { Config } from '@shelvio/api/config';
import { LoggerModule } from 'nestjs-pino';
import { APP_CONFIG } from './app-config';
import { AppController } from './app.controller';
import { CLOCK, clockProvider } from './clock';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health/health.controller';
import { ContractValidationPipe } from './http/contract-validation.pipe';
import { OriginGuard } from './http/origin.guard';
import { ProblemDetailsFilter } from './http/problem-details.filter';
import { googleOidcProvider, identityModule } from './identity/identity.wiring';
import { DailyJobsRunner, dailyJobsProvider } from './jobs/daily-jobs';
import { loggerOptions } from './logging/logger-options';

@Module({})
export class AppModule {
  /**
   * The API's composition root, built from the configuration validated at startup.
   * `logDestination` lets tests capture the logs; by default they go to stdout.
   */
  static register(config: Config, logDestination?: Writable): DynamicModule {
    return {
      module: AppModule,
      global: true,
      imports: [
        LoggerModule.forRoot(loggerOptions(config, logDestination)),
        DatabaseModule,
        identityModule,
      ],
      providers: [
        { provide: APP_CONFIG, useValue: config },
        clockProvider,
        googleOidcProvider,
        dailyJobsProvider,
        DailyJobsRunner,
        { provide: APP_FILTER, useClass: ProblemDetailsFilter },
        { provide: APP_GUARD, useClass: OriginGuard },
        { provide: APP_PIPE, useClass: ContractValidationPipe },
      ],
      exports: [APP_CONFIG, CLOCK, googleOidcProvider.provide],
      controllers: [AppController, HealthController],
    };
  }
}
