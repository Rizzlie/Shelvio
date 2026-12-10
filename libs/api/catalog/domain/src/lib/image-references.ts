import { items } from '@shelvio/api/db';
import type { ImageReferences } from '@shelvio/api/media/domain';
import { inArray, or } from 'drizzle-orm';

/**
 * Catalog's answer to Media's orphan sweep: the images some item points at as its cover or photo.
 * Every item row counts, soft-deleted ones and those of soft-deleted collections included
 * (ADR-0003), so their files stay; only a hard delete (account deletion) lets an image go.
 */
export const catalogImageReferences: ImageReferences = {
  async referencedAmong(imageIds, tx) {
    if (!imageIds.length) return new Set();
    const rows = await tx
      .select({ coverImageId: items.coverImageId, photoImageId: items.photoImageId })
      .from(items)
      .where(or(inArray(items.coverImageId, imageIds), inArray(items.photoImageId, imageIds)));
    const wanted = new Set(imageIds);
    return new Set(
      rows
        .flatMap((row) => [row.coverImageId, row.photoImageId])
        .filter((id): id is string => id !== null && wanted.has(id)),
    );
  },
};
