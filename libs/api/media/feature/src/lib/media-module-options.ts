import { ConfigurableModuleBuilder } from '@nestjs/common';
import type { MediaDependencies } from '@shelvio/api/media/domain';

/**
 * Media's dependencies, which the app chooses: the database, the file storage, the clock, where
 * covers may come from and the image URL base.
 */
export type MediaModuleOptions = MediaDependencies;

export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
  new ConfigurableModuleBuilder<MediaModuleOptions>().setClassMethodName('forRoot').build();
