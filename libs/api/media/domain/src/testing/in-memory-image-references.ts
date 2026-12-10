import type { ImageReferences } from '../lib/image-references';

/**
 * {@link ImageReferences} from a set the test fills, standing in for Catalog's items: add an
 * image id to `referenced` to point an item at it, delete it to unlink it.
 */
export class InMemoryImageReferences implements ImageReferences {
  readonly referenced = new Set<string>();

  async referencedAmong(imageIds: readonly string[]): Promise<Set<string>> {
    return new Set(imageIds.filter((id) => this.referenced.has(id)));
  }
}
