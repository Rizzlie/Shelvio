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
    await this.send(this.url(key), {
      method: 'PUT',
      body: Buffer.from(bytes),
      headers: { 'Content-Type': contentType, 'Cache-Control': IMMUTABLE_CACHE_CONTROL },
    });
  }

  async delete(key: string): Promise<void> {
    // S3 answers 204 for a key that holds nothing too.
    await this.send(this.url(key), { method: 'DELETE' });
  }

  /** Pages through ListObjectsV2 (up to 1000 keys a page) and keeps the objects older than `olderThan`. */
  async list(olderThan: Date): Promise<string[]> {
    const keys: string[] = [];
    let page = parseListPage(await this.send(this.listUrl(), { method: 'GET' }));
    for (;;) {
      keys.push(...page.objects.filter((o) => o.lastModified < olderThan).map((o) => o.key));
      if (page.nextToken === undefined) return keys;
      page = parseListPage(await this.send(this.listUrl(page.nextToken), { method: 'GET' }));
    }
  }

  /** Sends a signed request; the response body, which is S3's XML (or empty). */
  private async send(url: string, init: RequestInit): Promise<string> {
    const response = await this.client.fetch(url, init);
    // Always read the body so the connection is released.
    const body = await response.text();
    if (!response.ok) {
      const code = /<Code>([^<]*)<\/Code>/.exec(body)?.[1] ?? 'unknown';
      throw new Error(`S3 ${init.method} failed: ${response.status} ${code}`);
    }
    return body;
  }

  private bucketUrl(): string {
    const { endpoint, bucket } = this.options;
    return `${endpoint.replace(/\/+$/, '')}/${encodeURIComponent(bucket)}`;
  }

  private url(key: string): string {
    return `${this.bucketUrl()}/${encodeURIComponent(key)}`;
  }

  private listUrl(continuationToken?: string): string {
    const query = new URLSearchParams({ 'list-type': '2' });
    if (continuationToken !== undefined) query.set('continuation-token', continuationToken);
    return `${this.bucketUrl()}?${query}`;
  }
}

/** One page of a ListObjectsV2 answer. */
interface ListPage {
  objects: { key: string; lastModified: Date }[];
  /** Present while more pages follow. */
  nextToken?: string;
}

/** The five entities S3's XML escapes in keys and tokens. */
const XML_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

const unescapeXml = (text: string) =>
  text.replace(/&(amp|lt|gt|quot|apos);/g, (_, name: string) => XML_ENTITIES[name]);

/** The text of the first `<tag>` in `xml`, unescaped. */
const element = (xml: string, tag: string) => {
  const match = new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(xml);
  return match ? unescapeXml(match[1]) : undefined;
};

/**
 * Reads a ListObjectsV2 page with plain regular expressions: the answer is flat and machine-made,
 * so no XML parser is needed. An entry without a key or a readable time is left out, so nothing
 * ever deletes `''` (the bucket itself) or takes an unknown time for an old one.
 */
export function parseListPage(xml: string): ListPage {
  const objects = [...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)].flatMap(([, contents]) => {
    const key = element(contents, 'Key');
    const lastModified = new Date(element(contents, 'LastModified') ?? Number.NaN);
    return key && !Number.isNaN(lastModified.getTime()) ? [{ key, lastModified }] : [];
  });
  const truncated = element(xml, 'IsTruncated') === 'true';
  return { objects, nextToken: truncated ? element(xml, 'NextContinuationToken') : undefined };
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
