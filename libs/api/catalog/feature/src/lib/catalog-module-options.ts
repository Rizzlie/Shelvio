import { ConfigurableModuleBuilder } from '@nestjs/common';
import type { CatalogDependencies } from '@shelvio/api/catalog/domain';

/** Catalog's dependencies, which the app chooses. */
export type CatalogModuleOptions = CatalogDependencies;

export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
  new ConfigurableModuleBuilder<CatalogModuleOptions>().setClassMethodName('forRoot').build();
