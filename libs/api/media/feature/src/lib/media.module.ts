import { Module } from '@nestjs/common';
import { Media } from '@shelvio/api/media/domain';
import { ImagesController } from './images.controller';
import {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
  type MediaModuleOptions,
} from './media-module-options';
import { PhotoUploadInterceptor } from './photo-upload.interceptor';

/**
 * The Media module for Nest: the photo upload route, and `Media` for Catalog. The app passes in
 * the database, the file storage and `IMAGE_BASE_URL`, and imports the Identity module through
 * `forRootAsync({ imports })` for the session guard.
 */
@Module({
  controllers: [ImagesController],
  providers: [
    PhotoUploadInterceptor,
    {
      provide: Media,
      inject: [MODULE_OPTIONS_TOKEN],
      useFactory: (options: MediaModuleOptions) => new Media(options),
    },
  ],
  exports: [Media],
})
export class MediaModule extends ConfigurableModuleClass {}
