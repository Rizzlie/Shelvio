import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers';
import { IMMUTABLE_CACHE_CONTROL } from './file-storage';
import {
  createPublicBucket,
  parseListPage,
  type S3Options,
  S3FileStorage,
} from './s3-file-storage';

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

  it('lists the objects written before a given time', async () => {
    const storage = new S3FileStorage(options);
    await storage.put('listed-a.webp', new Uint8Array([1]), 'image/webp');
    await storage.put('listed-b.webp', new Uint8Array([2]), 'image/webp');

    // MinIO stamps objects with its own clock, so "before" is relative to now with some slack.
    const later = new Date(Date.now() + 60_000);
    const earlier = new Date(Date.now() - 60_000);
    const listedLater = await storage.list(later);
    const listedEarlier = await storage.list(earlier);
    await storage.delete('listed-a.webp');
    await storage.delete('listed-b.webp');

    expect(listedLater).toEqual(expect.arrayContaining(['listed-a.webp', 'listed-b.webp']));
    expect(listedEarlier).not.toContain('listed-a.webp');
    expect(listedEarlier).not.toContain('listed-b.webp');
  });

  it('creates the bucket idempotently', async () => {
    await createPublicBucket(options);
  });

  it('fails loudly with wrong credentials', async () => {
    const storage = new S3FileStorage({ ...options, secretAccessKey: 'wrong' });

    await expect(storage.put('x.webp', new Uint8Array([1]), 'image/webp')).rejects.toThrow(
      'S3 PUT failed: 403 SignatureDoesNotMatch',
    );
    await expect(storage.list(new Date())).rejects.toThrow(
      'S3 GET failed: 403 SignatureDoesNotMatch',
    );
  });
});

describe('parseListPage', () => {
  it('reads keys, their times and the token of the next page, unescaping XML', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">
  <Name>shelvio</Name><KeyCount>2</KeyCount><MaxKeys>2</MaxKeys><IsTruncated>true</IsTruncated>
  <Contents><Key>a&amp;b.webp</Key><LastModified>2026-12-01T10:00:00.000Z</LastModified><Size>3</Size></Contents>
  <Contents><Key>c.webp</Key><LastModified>2026-12-02T10:00:00.000Z</LastModified><Size>4</Size></Contents>
  <NextContinuationToken>token&lt;2&gt;</NextContinuationToken>
</ListBucketResult>`;

    expect(parseListPage(xml)).toEqual({
      objects: [
        { key: 'a&b.webp', lastModified: new Date('2026-12-01T10:00:00.000Z') },
        { key: 'c.webp', lastModified: new Date('2026-12-02T10:00:00.000Z') },
      ],
      nextToken: 'token<2>',
    });
  });

  it('leaves out an entry without a key or without a readable time', () => {
    const xml = `<ListBucketResult><IsTruncated>false</IsTruncated>
  <Contents><LastModified>2026-12-01T10:00:00.000Z</LastModified></Contents>
  <Contents><Key></Key><LastModified>2026-12-01T10:00:00.000Z</LastModified></Contents>
  <Contents><Key>no-time.webp</Key></Contents>
  <Contents><Key>bad-time.webp</Key><LastModified>yesterday</LastModified></Contents>
  <Contents><Key>kept.webp</Key><LastModified>2026-12-01T10:00:00.000Z</LastModified></Contents>
</ListBucketResult>`;

    expect(parseListPage(xml).objects).toEqual([
      { key: 'kept.webp', lastModified: new Date('2026-12-01T10:00:00.000Z') },
    ]);
  });

  it('has no next token on the last page, and no objects in an empty bucket', () => {
    const xml =
      '<ListBucketResult><Name>shelvio</Name><KeyCount>0</KeyCount><IsTruncated>false</IsTruncated></ListBucketResult>';

    expect(parseListPage(xml)).toEqual({ objects: [], nextToken: undefined });
  });
});
