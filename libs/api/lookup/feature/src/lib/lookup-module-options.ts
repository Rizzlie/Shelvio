import { ConfigurableModuleBuilder } from '@nestjs/common';
import type { LookupDependencies } from '@shelvio/api/lookup/domain';

/**
 * Metadata Lookup's dependencies, which the app chooses: the metadata sources, real or fake,
 * where their covers may be, and the clock that paces them, ages the cache and counts searches.
 * The module gives it its logger.
 */
export type LookupModuleOptions = Omit<LookupDependencies, 'logger'>;

export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
  new ConfigurableModuleBuilder<LookupModuleOptions>().setClassMethodName('forRoot').build();
