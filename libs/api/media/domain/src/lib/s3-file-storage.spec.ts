import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers';
import { IMMUTABLE_CACHE_CONTROL } from './file-storage';
import { createPublicBucket, type S3Options, S3FileStorage } from './s3-file-storage';

/** The image `compose.yaml` and the e2e stack run. */
const MINIO_IMAGE =
  'chainguard/minio:latest@sha256:e9cf6b99c226e9539ed0f14b6f00e37b07da153c7ba1f4f8709c807574b471ec';

describe('S3FileStorage against MinIO', () => {
  let minio: StartedTestContainer;
  let options: S3Options;

  beforeAll(async () => {
    minio = await new GenericContainer(MINIO_IMAGE)
      .withCommand(['server', '/data'])
      .withEnvironment({
        MINIO_ROOT_USER: 'shelvio-test',
        MINIO_ROOT_PASSWORD: 'shelvio-test-secret',
      })
      .withExposedPorts(9000)
      .withWaitStrategy(Wait.forHttp('/minio/health/live', 9000))
      .start();
    options = {
      endpoint: `http://${minio.getHost()}:${minio.getMappedPort(9000)}`,
      region: 'us-east-1',
      accessKeyId: 'shelvio-test',
      secretAccessKey: 'shelvio-test-secret',
      bucket: 'shelvio',
    };
    await createPublicBucket(options);
  }, 120_000);

  afterAll(async () => {
    await minio?.stop();
  });

  const publicUrl = (key: string) => `${options.endpoint}/${options.bucket}/${key}`;

  it('writes an object anyone can read, cached as immutable, and deletes it', async () => {
    const storage = new S3FileStorage(options);
    const bytes = new Uint8Array([1, 2, 3, 4]);

    await storage.put('abc_-123.webp', bytes, 'image/webp');

    const read = await fetch(publicUrl('abc_-123.webp'));
    expect(read.status).toBe(200);
    expect(read.headers.get('content-type')).toBe('image/webp');
    expect(read.headers.get('cache-control')).toBe(IMMUTABLE_CACHE_CONTROL);
    expect(new Uint8Array(await read.arrayBuffer())).toEqual(bytes);

    await storage.delete('abc_-123.webp');
    await storage.delete('abc_-123.webp');

    expect((await fetch(publicUrl('abc_-123.webp'))).status).toBe(404);
  });

  it('creates the bucket idempotently', async () => {
    await createPublicBucket(options);
  });

  it('fails loudly with wrong credentials', async () => {
    const storage = new S3FileStorage({ ...options, secretAccessKey: 'wrong' });

    await expect(storage.put('x.webp', new Uint8Array([1]), 'image/webp')).rejects.toThrow(
      'S3 PUT failed: 403 SignatureDoesNotMatch',
    );
  });
});
