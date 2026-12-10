import { Writable } from 'node:stream';
import { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Config, parseConfig } from '@shelvio/api/config';
import { InMemoryFileStorage } from '@shelvio/api/media/domain/testing';
import { AppModule } from '../app/app.module';
import { configureApp } from '../app/configure-app';
import { FILE_STORAGE } from '../app/media/media.wiring';

export function testConfig(overrides: Partial<Record<keyof Config, string>> = {}): Config {
  return parseConfig({
    NODE_ENV: 'test',
    API_PORT: '3000',
    DATABASE_URL: 'postgres://shelvio:shelvio@127.0.0.1:5432/shelvio',
    APP_ORIGIN: 'http://localhost:4200',
    GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'test-client-secret',
    GOOGLE_REDIRECT_URI: 'http://localhost:4200/api/auth/google/callback',
    SIGNUP_ALLOWLIST: '',
    LOG_LEVEL: 'silent',
    // `startTestApp` replaces the file storage (`FILE_STORAGE`), so nothing reaches this endpoint.
    S3_ENDPOINT: 'http://127.0.0.1:1',
    S3_REGION: 'us-east-1',
    S3_ACCESS_KEY_ID: 'test',
    S3_SECRET_ACCESS_KEY: 'test-secret',
    S3_BUCKET: 'shelvio-test',
    IMAGE_BASE_URL: 'https://img.example.test',
    ...overrides,
  });
}

/** Collects everything the API logs, one parsed JSON object per line. */
export class LogCapture extends Writable {
  readonly raw: string[] = [];

  override _write(chunk: Buffer, _encoding: string, done: () => void): void {
    this.raw.push(chunk.toString());
    done();
  }

  get text(): string {
    return this.raw.join('');
  }

  get entries(): Record<string, unknown>[] {
    return this.text
      .split('\n')
      .filter((line) => line.trim().length > 0)
      .map((line) => JSON.parse(line) as Record<string, unknown>);
  }
}

export interface TestApp {
  app: INestApplication;
  baseUrl: string;
}

export interface TestAppOptions {
  /** Receives the API's logs instead of stdout. */
  logStream?: Writable;
  /** Test-only controllers mounted next to the real ones, behind the same app-wide setup. */
  controllers?: Type[];
  /**
   * Replacements for the app's own providers, such as Google as the fake OIDC provider. The file
   * storage is an empty in-memory one unless replaced here.
   */
  providers?: { provide: unknown; useValue: unknown }[];
}

/** Starts the real API module in-process on a random loopback port. */
export async function startTestApp(
  config: Config,
  { logStream, controllers = [], providers = [] }: TestAppOptions = {},
): Promise<TestApp> {
  const builder = Test.createTestingModule({
    imports: [AppModule.register(config, { logDestination: logStream })],
    controllers,
  });
  // The default storage stamps objects with the system clock; a test that ages objects with a
  // fake clock passes its own `InMemoryFileStorage(clock)` as `FILE_STORAGE`.
  const replacements = [
    { provide: FILE_STORAGE, useValue: new InMemoryFileStorage() },
    ...providers,
  ];
  for (const { provide, useValue } of replacements)
    builder.overrideProvider(provide).useValue(useValue);
  const moduleRef = await builder.compile();
  const app = configureApp(moduleRef.createNestApplication({ bufferLogs: true }));
  await app.listen(0, '127.0.0.1');
  return { app, baseUrl: await app.getUrl() };
}
