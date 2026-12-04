import { ConfigurableModuleBuilder } from '@nestjs/common';
import type { CollectionsDependencies } from '@shelvio/api/collections/domain';

/** Collections & Access's dependencies, which the app chooses. */
export type CollectionsModuleOptions = CollectionsDependencies;

export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
  new ConfigurableModuleBuilder<CollectionsModuleOptions>().setClassMethodName('forRoot').build();
