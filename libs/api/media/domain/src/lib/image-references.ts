import type { Database } from '@shelvio/api/db';

/** A transaction on the shared database, as Drizzle hands it to `db.transaction(...)`. */
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/**
 * What the orphan sweep needs from Catalog without importing it (spec "Workspace and module
 * boundaries"): Catalog depends on Media and owns the items that point at images, so Media owns
 * this narrow interface and the API app wires Catalog's implementation in.
 */
export interface ImageReferences {
  /**
   * Which of `imageIds` some item points at as its cover or photo, read in `tx`. Every item
   * counts, soft-deleted ones and those of soft-deleted collections included (ADR-0003).
   */
  referencedAmong(imageIds: readonly string[], tx: Transaction): Promise<Set<string>>;
}
