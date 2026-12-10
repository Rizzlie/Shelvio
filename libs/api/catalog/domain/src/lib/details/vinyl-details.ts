import { vinylDetails } from '@shelvio/api/db';
import type { ExternalIds, VinylDetails } from '@shelvio/shared/contracts';
import { eq } from 'drizzle-orm';
import type { ItemTypeDetails } from './item-type-details';

type VinylRow = typeof vinylDetails.$inferSelect;

const read = (row: VinylRow): VinylDetails => ({
  label: row.label,
  catalogueNumber: row.catalogueNumber,
  country: row.country,
  year: row.year,
  originalYear: row.originalYear,
  discCount: row.discCount,
  size: row.size,
  speed: row.speed,
  releaseKind: row.releaseKind,
  reissue: row.reissue,
  formatNotes: row.formatNotes,
  barcode: row.barcode,
});

const externalIdsOf = (row: VinylRow): ExternalIds => ({
  ...((row.discogsReleaseId || row.discogsMasterId) && {
    discogs: { releaseId: row.discogsReleaseId, masterId: row.discogsMasterId },
  }),
  ...((row.musicbrainzReleaseId || row.musicbrainzReleaseGroupId) && {
    musicBrainz: {
      releaseId: row.musicbrainzReleaseId,
      releaseGroupId: row.musicbrainzReleaseGroupId,
    },
  }),
});

/** A vinyl record's `vinyl_details` row. */
export const VINYL_DETAILS: ItemTypeDetails<'vinyl'> = {
  prepare: (values) => ({
    searchable: [values.label, values.catalogueNumber, values.barcode],
    insert: (
      db,
      itemId,
      { discogsReleaseId, discogsMasterId, musicbrainzReleaseId, musicbrainzReleaseGroupId },
    ) =>
      db.insert(vinylDetails).values({
        ...values,
        itemId,
        discogsReleaseId,
        discogsMasterId,
        musicbrainzReleaseId,
        musicbrainzReleaseGroupId,
      }),
    update: (db, itemId) =>
      db.update(vinylDetails).set(values).where(eq(vinylDetails.itemId, itemId)),
  }),
  load: async (db, itemId) => {
    const [row] = await db.select().from(vinylDetails).where(eq(vinylDetails.itemId, itemId));
    return row && { itemType: 'vinyl', vinyl: read(row), externalIds: externalIdsOf(row) };
  },
};
