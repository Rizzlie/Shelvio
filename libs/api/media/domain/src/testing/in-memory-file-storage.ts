import { type Clock, systemClock } from '@shelvio/api/clock';
import type { FileStorage } from '../lib/file-storage';

/** A stored object, as the S3 adapter would have written it. */
export interface StoredObject {
  bytes: Uint8Array;
  contentType: string;
  /** When it was written, by the storage's clock: S3's `LastModified`. */
  storedAt: Date;
}

/** {@link FileStorage} in a map, for tests: no object store needed. */
export class InMemoryFileStorage implements FileStorage {
  readonly objects = new Map<string, StoredObject>();

  /** `clock` stamps each object as it is written; pass a fake one to age objects in a test. */
  constructor(private readonly clock: Clock = systemClock) {}

  async put(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
    this.objects.set(key, {
      bytes: Uint8Array.from(bytes),
      contentType,
      storedAt: this.clock.now(),
    });
  }

  async delete(key: string): Promise<void> {
    this.objects.delete(key);
  }

  async list(olderThan: Date): Promise<string[]> {
    return [...this.objects]
      .filter(([, object]) => object.storedAt < olderThan)
      .map(([key]) => key);
  }
}
