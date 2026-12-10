import { Logger, Module } from '@nestjs/common';
import { Lookup } from '@shelvio/api/lookup/domain';
import {
  ConfigurableModuleClass,
  type LookupModuleOptions,
  MODULE_OPTIONS_TOKEN,
} from './lookup-module-options';
import { LookupsController } from './lookups.controller';

/**
 * The Metadata Lookup module for Nest: the lookup routes, and `Lookup` for Catalog, which reads
 * a candidate again when an item is saved from one. The app passes in the metadata sources and
 * imports the Identity module through `forRootAsync({ imports })` for the session guard.
 */
@Module({
  controllers: [LookupsController],
  providers: [
    {
      provide: Lookup,
      inject: [MODULE_OPTIONS_TOKEN],
      useFactory: (options: LookupModuleOptions) =>
        new Lookup({ ...options, logger: new Logger(Lookup.name) }),
    },
  ],
  exports: [Lookup],
})
export class LookupModule extends ConfigurableModuleClass {}
