import { join } from 'node:path';
import { Test } from '@nestjs/testing';
import type { Config } from '@shelvio/api/config';
import { parseConfig } from '@shelvio/api/config';
import { runMigrations } from '@shelvio/api/db';
import type { GoogleOidc } from '@shelvio/api/identity/domain';
import { type CoverOrigins, fakeSources } from '@shelvio/api/lookup/domain';
import { createPublicBucket } from '@shelvio/api/media/domain';
import * as client from 'openid-client';
import { AppModule } from '../src/app/app.module';
import { configureApp } from '../src/app/configure-app';
import { GOOGLE_OIDC } from '../src/app/identity/identity.wiring';
import { ALLOWED_COVER_ORIGINS, METADATA_SOURCES } from '../src/app/lookup/lookup.wiring';
import { e2eAccounts } from './accounts';
import { assertE2eEnvironment } from './e2e-environment';
import { writeReadyFile } from './ready-file';
import { seed } from './seed';

/**
 * The e2e-only API entrypoint, built by `webpack.e2e.config.js` into its own bundle and never part
 * of the normal API build. It is the one place that points `openid-client` at the fake Google:
 * the metadata's endpoints are on loopback, its issuer is still Google's, so ID tokens are
 * verified exactly as in production. Production has no switch, flag or endpoint for this.
 * It is also the one place that lets covers come from loopback: the runner's cover server.
 */

/** Copied next to this bundle by `webpack.e2e.config.js`. */
const BUNDLED_MIGRATIONS_FOLDER = join(__dirname, 'migrations');

const GOOGLE_ISSUER = 'https://accounts.google.com';

/** Google as `openid-client` sees it, with the fake provider's metadata in place of discovery. */
async function fakeGoogle(config: Config, providerUrl: string): Promise<GoogleOidc> {
  const response = await fetch(`${providerUrl}/.well-known/openid-configuration`);
  if (!response.ok) throw new Error(`Fake Google discovery returned ${response.status}`);
  const metadata = (await response.json()) as client.ServerMetadata;
  if (metadata.issuer !== GOOGLE_ISSUER) throw new Error('Fake Google must claim Google as issuer');
  const configuration = new client.Configuration(
    metadata,
    config.GOOGLE_CLIENT_ID,
    config.GOOGLE_CLIENT_SECRET,
  );
  // The fake speaks plain HTTP on loopback.
  client.allowInsecureRequests(configuration);
  return { redirectUri: config.GOOGLE_REDIRECT_URI, configuration: async () => configuration };
}

/** Every fake source's covers are on the runner's cover server, and nowhere else. */
const coversFrom = (origin: string): CoverOrigins => ({
  bn: [origin],
  eisbn: [origin],
  openlibrary: [origin],
  discogs: [origin],
  musicbrainz: [origin],
});

async function bootstrap(): Promise<void> {
  const { runId, providerUrl, coversUrl } = assertE2eEnvironment(process.env);
  // The e2e allowlist is part of the seed's story (`accounts.ts`), so it is set here, not by the
  // runner; lookups always answer from the scripted catalogue, never from live services.
  const config = parseConfig({
    ...process.env,
    SIGNUP_ALLOWLIST: e2eAccounts.owner.email,
    LOOKUP_SOURCES: 'fake',
  });
  await runMigrations(config.DATABASE_URL, BUNDLED_MIGRATIONS_FOLDER);
  await seed(config.DATABASE_URL);
  await createPublicBucket({
    endpoint: config.S3_ENDPOINT,
    region: config.S3_REGION,
    accessKeyId: config.S3_ACCESS_KEY_ID,
    secretAccessKey: config.S3_SECRET_ACCESS_KEY,
    bucket: config.S3_BUCKET,
  });
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.register(config)] })
    .overrideProvider(GOOGLE_OIDC)
    .useValue(await fakeGoogle(config, providerUrl))
    .overrideProvider(METADATA_SOURCES)
    .useValue(fakeSources({ coverOrigin: coversUrl }))
    .overrideProvider(ALLOWED_COVER_ORIGINS)
    .useValue(coversFrom(coversUrl))
    .compile();
  const app = configureApp(moduleRef.createNestApplication({ bufferLogs: true }));
  // A kernel-assigned port, reported through the ready file; `API_PORT` is not used here.
  await app.listen(0, '127.0.0.1');
  await writeReadyFile(process.env, { runId, url: await app.getUrl() });
}

bootstrap().catch((error: unknown) => {
  // Only the message: driver errors may carry connection details.
  console.error(`E2E API startup failed: ${(error as Error).message}`);
  process.exit(1);
});
