import { catalogImageReferences } from '@shelvio/api/catalog/domain';
import type { Clock } from '@shelvio/api/clock';
import type { Config } from '@shelvio/api/config';
import { createDatabase } from '@shelvio/api/db';
import { type FileStorage, S3FileStorage } from '@shelvio/api/media/domain';
import { MediaModule } from '@shelvio/api/media/feature';
import type { Pool } from 'pg';
import { APP_CONFIG } from '../app-config';
import { CLOCK } from '../clock';
import { DATABASE_POOL, DatabaseModule } from '../database/database.module';
import { identityModule } from '../identity/identity.wiring';

/** Injection token for Media's {@link FileStorage}; tests replace it with the in-memory one. */
export const FILE_STORAGE = Symbol('FILE_STORAGE');

/** The image bucket over its S3 API: R2 in production, MinIO locally and in e2e. */
export const fileStorageProvider = {
  provide: FILE_STORAGE,
  inject: [APP_CONFIG],
  useFactory: (config: Config): FileStorage =>
    new S3FileStorage({
      endpoint: config.S3_ENDPOINT,
      region: config.S3_REGION,
      accessKeyId: config.S3_ACCESS_KEY_ID,
      secretAccessKey: config.S3_SECRET_ACCESS_KEY,
      bucket: config.S3_BUCKET,
    }),
};

/** Media, wired to the app's database, file storage, clock, Catalog's image references and image URLs, behind Identity's session guard. */
export const mediaModule = MediaModule.forRootAsync({
  imports: [DatabaseModule, identityModule],
  inject: [APP_CONFIG, DATABASE_POOL, FILE_STORAGE, CLOCK],
  useFactory: (config: Config, pool: Pool, storage: FileStorage, clock: Clock) => ({
    db: createDatabase(pool),
    storage,
    clock,
    imageReferences: catalogImageReferences,
    imageBaseUrl: config.IMAGE_BASE_URL,
  }),
});
