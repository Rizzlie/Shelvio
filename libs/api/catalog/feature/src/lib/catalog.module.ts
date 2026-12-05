import { Module } from '@nestjs/common';
import { Catalog } from '@shelvio/api/catalog/domain';
import {
  type CatalogModuleOptions,
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
} from './catalog-module-options';
import { CollectionItemsController, ItemsController } from './items.controller';

/**
 * The Catalog module for Nest: the item routes. The app passes in the database and Collections &
 * Access, and imports the Identity module through `forRootAsync({ imports })` for the session
 * guard.
 */
@Module({
  controllers: [CollectionItemsController, ItemsController],
  providers: [
    {
      provide: Catalog,
      inject: [MODULE_OPTIONS_TOKEN],
      useFactory: (options: CatalogModuleOptions) => new Catalog(options),
    },
  ],
  exports: [Catalog],
})
export class CatalogModule extends ConfigurableModuleClass {}
