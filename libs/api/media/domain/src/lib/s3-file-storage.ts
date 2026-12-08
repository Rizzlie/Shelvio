import { AwsClient } from 'aws4fetch';
import { type FileStorage, IMMUTABLE_CACHE_CONTROL } from './file-storage';

/** Where the S3 API of the bucket is, and the credentials allowed to write to it. */
export interface S3Options {
  /** The S3 API's origin: R2's account endpoint, or MinIO's (`http://127.0.0.1:9000`). */
  endpoint: string;
  /** `auto` for R2; any region for MinIO. */
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

/**
 * {@link FileStorage} over the S3 API, which both R2 and MinIO speak. Requests use path-style
 * URLs (`<endpoint>/<bucket>/<key>`) signed with AWS Signature V4, so no SDK is needed.
 */
export class S3FileStorage implements FileStorage {
  private readonly client: AwsClient;

  constructor(private readonly options: S3Options) {
    this.client = new AwsClient({
      accessKeyId: options.accessKeyId,
      secretAccessKey: options.secretAccessKey,
      region: options.region,
      service: 's3',
      retries: 2,
    });
  }

  async put(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
    await this.send(key, {
      method: 'PUT',
      body: Buffer.from(bytes),
      headers: { 'Content-Type': contentType, 'Cache-Control': IMMUTABLE_CACHE_CONTROL },
    });
  }

  async delete(key: string): Promise<void> {
    // S3 answers 204 for a key that holds nothing too.
    await this.send(key, { method: 'DELETE' });
  }

  private async send(key: string, init: RequestInit): Promise<void> {
    const response = await this.client.fetch(this.url(key), init);
    // The body would only be an S3 error document; read it so the connection is released.
    const detail = await response.text();
    if (!response.ok) {
      const code = /<Code>([^<]*)<\/Code>/.exec(detail)?.[1] ?? 'unknown';
      throw new Error(`S3 ${init.method} failed: ${response.status} ${code}`);
    }
  }

  private url(key: string): string {
    const { endpoint, bucket } = this.options;
    return `${endpoint.replace(/\/+$/, '')}/${encodeURIComponent(bucket)}/${encodeURIComponent(key)}`;
  }
}

/**
 * Creates the bucket with public read, if it doesn't exist yet: for MinIO in development and e2e
 * only. Production's R2 bucket is created by hand and made public through Cloudflare (ADR-0005).
 */
export async function createPublicBucket(options: S3Options): Promise<void> {
  const client = new AwsClient({ ...options, service: 's3', retries: 2 });
  const bucketUrl = `${options.endpoint.replace(/\/+$/, '')}/${encodeURIComponent(options.bucket)}`;
  const created = await client.fetch(bucketUrl, { method: 'PUT' });
  const createdBody = await created.text();
  if (!created.ok && !createdBody.includes('BucketAlreadyOwnedByYou')) {
    throw new Error(`Creating bucket ${options.bucket} failed: ${created.status}`);
  }
  const policy = {
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { AWS: ['*'] },
        Action: ['s3:GetObject'],
        Resource: [`arn:aws:s3:::${options.bucket}/*`],
      },
    ],
  };
  const published = await client.fetch(`${bucketUrl}?policy`, {
    method: 'PUT',
    body: JSON.stringify(policy),
    headers: { 'Content-Type': 'application/json' },
  });
  await published.text();
  if (!published.ok) {
    throw new Error(`Making bucket ${options.bucket} public failed: ${published.status}`);
  }
}
