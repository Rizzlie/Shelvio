import type { FileStorage } from '../lib/file-storage';

/** A stored object, as the S3 adapter would have written it. */
export interface StoredObject {
  bytes: Uint8Array;
  contentType: string;
}

/** {@link FileStorage} in a map, for tests: no object store needed. */
export class InMemoryFileStorage implements FileStorage {
  readonly objects = new Map<string, StoredObject>();

  async put(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
    this.objects.set(key, { bytes: Uint8Array.from(bytes), contentType });
  }

  async delete(key: string): Promise<void> {
    this.objects.delete(key);
  }
}
