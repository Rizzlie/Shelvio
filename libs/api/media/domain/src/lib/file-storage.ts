/**
 * Where Media keeps image files (ADR-0005): a public bucket that serves each object at
 * `IMAGE_BASE_URL` + its key. Two adapters: `S3FileStorage` (Cloudflare R2 in production, MinIO
 * locally and in e2e) and `InMemoryFileStorage` for tests (`@shelvio/api/media/domain/testing`).
 * Keys are never reused, so an object is written once and never changes.
 */
export interface FileStorage {
  /** Stores `bytes` under `key`, served as `contentType` and cached as {@link IMMUTABLE_CACHE_CONTROL}. */
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** Removes the object under `key`; a key that holds nothing is not an error. */
  delete(key: string): Promise<void>;
  /**
   * The keys of every object in the whole bucket written before `olderThan`, in no particular
   * order: what the orphan sweep may remove once it knows no image row holds them. Safe only
   * because the bucket holds nothing but Media's image variants (ADR-0005).
   */
  list(olderThan: Date): Promise<string[]>;
}

/** Every object is written once under a fresh key, so browsers and the CDN may keep it forever. */
export const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';
