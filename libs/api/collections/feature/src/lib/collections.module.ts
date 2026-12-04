import { Module } from '@nestjs/common';
import { Collections } from '@shelvio/api/collections/domain';
import {
  type CollectionsModuleOptions,
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
} from './collections-module-options';
import { CollectionsController } from './collections.controller';

/**
 * The Collections & Access module for Nest: the `/collections` routes, and `Collections` for the
 * modules that ask it for access. The app passes in the database and the clock, and imports the
 * Identity module through `forRootAsync({ imports })` for the session guard.
 */
@Module({
  controllers: [CollectionsController],
  providers: [
    {
      provide: Collections,
      inject: [MODULE_OPTIONS_TOKEN],
      useFactory: (options: CollectionsModuleOptions) => new Collections(options),
    },
  ],
  exports: [Collections],
})
export class CollectionsModule extends ConfigurableModuleClass {}
