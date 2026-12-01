import { assertOwnedContainer, assertRunId, containerName, databaseName } from './safety.mjs';

const RUN_ID = '0123456789abcdef01234567';
const OTHER_RUN_ID = 'fedcba9876543210fedcba98';

/** What `docker inspect` reports for a container, reduced to what ownership depends on. */
function inspected({ name, labels }) {
  return { Name: `/${name}`, Config: { Labels: labels } };
}

const ownedPostgres = () =>
  inspected({
    name: `shelvio-e2e-postgres-${RUN_ID}`,
    labels: { 'shelvio.e2e.run': RUN_ID, 'shelvio.e2e.role': 'postgres' },
  });

describe('run identity', () => {
  it('names each container after its role and the run', () => {
    expect(containerName(RUN_ID, 'postgres')).toBe(`shelvio-e2e-postgres-${RUN_ID}`);
    expect(containerName(RUN_ID, 'minio')).toBe(`shelvio-e2e-minio-${RUN_ID}`);
  });

  it('names the database the way the e2e API’s guard expects', () => {
    expect(databaseName(RUN_ID)).toBe(`shelvio_e2e_${RUN_ID}`);
  });

  it.each([[undefined], [''], ['ABCDEF0123456789abcdef01'], [`${RUN_ID}0`], ['x; rm -rf /']])(
    'refuses %s as a run id',
    (runId) => {
      expect(() => assertRunId(runId)).toThrow(/run id/);
    },
  );
});

describe('container ownership before removal', () => {
  it('accepts the container this run created for the role', () => {
    expect(() => assertOwnedContainer(ownedPostgres(), RUN_ID, 'postgres')).not.toThrow();
  });

  it.each([
    [
      'another run’s container',
      inspected({
        name: `shelvio-e2e-postgres-${OTHER_RUN_ID}`,
        labels: { 'shelvio.e2e.run': OTHER_RUN_ID, 'shelvio.e2e.role': 'postgres' },
      }),
    ],
    [
      'a container with this run’s name but another run’s label',
      inspected({
        name: `shelvio-e2e-postgres-${RUN_ID}`,
        labels: { 'shelvio.e2e.run': OTHER_RUN_ID, 'shelvio.e2e.role': 'postgres' },
      }),
    ],
    [
      'a container with this run’s label but another name',
      inspected({
        name: 'shelvio-postgres-1',
        labels: { 'shelvio.e2e.run': RUN_ID, 'shelvio.e2e.role': 'postgres' },
      }),
    ],
    [
      'this run’s container for another role',
      inspected({
        name: `shelvio-e2e-minio-${RUN_ID}`,
        labels: { 'shelvio.e2e.run': RUN_ID, 'shelvio.e2e.role': 'minio' },
      }),
    ],
    ['the local development database', inspected({ name: 'shelvio-postgres-1', labels: {} })],
    ['a container without labels', { Name: `/shelvio-e2e-postgres-${RUN_ID}`, Config: {} }],
  ])('refuses to remove %s', (_case, container) => {
    expect(() => assertOwnedContainer(container, RUN_ID, 'postgres')).toThrow(/not owned/);
  });
});
