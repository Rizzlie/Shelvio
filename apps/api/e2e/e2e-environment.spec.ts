import { assertE2eEnvironment } from './e2e-environment';

const RUN_ID = '0123456789abcdef01234567';
const OTHER_RUN_ID = 'fedcba9876543210fedcba98';
const PASSWORD = 'run-secret-password';

/** The environment the e2e stack hands its processes. */
function runnerEnvironment(overrides: Record<string, string | undefined> = {}) {
  return {
    NODE_ENV: 'test',
    SHELVIO_E2E_RUN_ID: RUN_ID,
    DATABASE_URL: `postgresql://shelvio_e2e:${PASSWORD}@127.0.0.1:55432/shelvio_e2e_${RUN_ID}`,
    SHELVIO_E2E_PROVIDER_URL: 'http://127.0.0.1:53124',
    SHELVIO_E2E_COVERS_URL: 'http://127.0.0.1:53125',
    S3_ENDPOINT: 'http://127.0.0.1:59000',
    ...overrides,
  };
}

describe('the e2e environment guard', () => {
  it('accepts the environment the e2e stack creates for one run', () => {
    expect(assertE2eEnvironment(runnerEnvironment())).toEqual({
      runId: RUN_ID,
      providerUrl: 'http://127.0.0.1:53124',
      coversUrl: 'http://127.0.0.1:53125',
    });
  });

  it.each([['production'], ['development'], [undefined]])(
    'refuses to start when NODE_ENV is %s',
    (nodeEnv) => {
      expect(() => assertE2eEnvironment(runnerEnvironment({ NODE_ENV: nodeEnv }))).toThrow(
        /NODE_ENV/,
      );
    },
  );

  it.each([[undefined], [''], ['not-a-run-id'], [`${RUN_ID}0`]])(
    'refuses to start without a valid run id (%s)',
    (runId) => {
      expect(() => assertE2eEnvironment(runnerEnvironment({ SHELVIO_E2E_RUN_ID: runId }))).toThrow(
        /run id/,
      );
    },
  );

  it.each([
    ['a database on another host', `postgresql://u:p@db.example.com:5432/shelvio_e2e_${RUN_ID}`],
    ['a database reached by a host name', `postgresql://u:p@localhost:5432/shelvio_e2e_${RUN_ID}`],
    ['the development database', 'postgresql://shelvio:shelvio@127.0.0.1:5434/shelvio'],
    ['another run’s database', `postgresql://u:p@127.0.0.1:5432/shelvio_e2e_${OTHER_RUN_ID}`],
    [
      'a database whose name only starts with this run’s',
      `postgresql://u:p@127.0.0.1:5432/shelvio_e2e_${RUN_ID}_x`,
    ],
    ['no database', undefined],
    ['something that is not a URL', 'not a url'],
  ])('refuses to start against %s', (_case, databaseUrl) => {
    expect(() => assertE2eEnvironment(runnerEnvironment({ DATABASE_URL: databaseUrl }))).toThrow(
      /DATABASE_URL/,
    );
  });

  it.each([
    ['Google itself', 'https://accounts.google.com'],
    ['a provider on another host', 'http://fake-google.example.com:8080'],
    ['a provider reached by a host name', 'http://localhost:53124'],
    ['no provider', undefined],
    ['something that is not a URL', 'not a url'],
  ])('refuses to start with %s as the provider', (_case, providerUrl) => {
    expect(() =>
      assertE2eEnvironment(runnerEnvironment({ SHELVIO_E2E_PROVIDER_URL: providerUrl })),
    ).toThrow(/SHELVIO_E2E_PROVIDER_URL/);
  });

  it.each([
    ['R2', 'https://account.r2.cloudflarestorage.com'],
    ['the development MinIO by host name', 'http://localhost:9000'],
    ['storage on another host', 'http://minio.example.com:9000'],
    ['no storage', undefined],
  ])('refuses to start with %s as the image storage', (_case, endpoint) => {
    expect(() => assertE2eEnvironment(runnerEnvironment({ S3_ENDPOINT: endpoint }))).toThrow(
      /S3_ENDPOINT/,
    );
  });

  it.each([
    ['a real source', 'https://covers.openlibrary.org'],
    ['a server reached by a host name', 'http://localhost:53125'],
    ['no server', undefined],
  ])('refuses to start with %s for the covers', (_case, coversUrl) => {
    expect(() =>
      assertE2eEnvironment(runnerEnvironment({ SHELVIO_E2E_COVERS_URL: coversUrl })),
    ).toThrow(/SHELVIO_E2E_COVERS_URL/);
  });

  it('never repeats the database password in its refusal', () => {
    expect(() =>
      assertE2eEnvironment(
        runnerEnvironment({ DATABASE_URL: `postgresql://u:${PASSWORD}@db.example.com/shelvio` }),
      ),
    ).toThrow(expect.objectContaining({ message: expect.not.stringContaining(PASSWORD) }));
  });
});
