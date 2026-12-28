import { Module } from '@nestjs/common';
import { Catalog } from '@shelvio/api/catalog/domain';
import {
  type CatalogModuleOptions,
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
} from './catalog-module-options';
import { CreatorsController } from './creators.controller';
import { DuplicatesController } from './duplicates.controller';
import { GenresController } from './genres.controller';
import { CollectionItemsController, ItemsController } from './items.controller';
import {
  CollectionShelvesController,
  CollectionTagsController,
  ShelvesController,
  TagsController,
} from './organisation.controller';

/**
 * The Catalog module for Nest: the item, creator, duplicate, genre, shelf and tag routes. The app passes in the database and Collections &
 * Access, and imports the Identity module through `forRootAsync({ imports })` for the session
 * guard.
 */
@Module({
  controllers: [
    CollectionItemsController,
    ItemsController,
    CreatorsController,
    DuplicatesController,
    GenresController,
    CollectionShelvesController,
    ShelvesController,
    CollectionTagsController,
    TagsController,
  ],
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
