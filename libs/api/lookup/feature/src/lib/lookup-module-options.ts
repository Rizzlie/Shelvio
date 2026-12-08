import { ConfigurableModuleBuilder } from '@nestjs/common';
import type { LookupDependencies } from '@shelvio/api/lookup/domain';

/** Metadata Lookup's dependencies, which the app chooses: the metadata sources, real or fake. */
export type LookupModuleOptions = LookupDependencies;

export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
  new ConfigurableModuleBuilder<LookupModuleOptions>().setClassMethodName('forRoot').build();
