import { ITEM_LIMITS, ReleaseKind, VinylSize, VinylSpeed } from '@shelvio/shared/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  char,
  check,
  index,
  integer,
  pgTable,
  smallint,
  text,
  uuid,
} from 'drizzle-orm/pg-core';
import { enumCheck, textEnum } from '../../columns';
import { trimmedText, yearRange } from './columns';
import { detailsKey, detailsOf } from './details-key';

/** What a vinyl record is: one row per vinyl item. External-ID columns are indexed, never unique. */
export const vinylDetails = pgTable(
  'vinyl_details',
  {
    ...detailsKey('vinyl'),
    label: text(),
    catalogueNumber: text(),
    /** ISO 3166-1 alpha-2. */
    country: char({ length: 2 }),
    /** This pressing's year. */
    year: smallint(),
    /** The first release's year. */
    originalYear: smallint(),
    discCount: smallint(),
    size: textEnum(VinylSize.options),
    speed: textEnum(VinylSpeed.options),
    releaseKind: textEnum(ReleaseKind.options),
    reissue: boolean().notNull().default(false),
    formatNotes: text(),
    /** EAN or UPC digits. Not an identity: represses share it, so it is never matched on. */
    barcode: text(),
    discogsReleaseId: integer(),
    discogsMasterId: integer(),
    musicbrainzReleaseId: uuid(),
    musicbrainzReleaseGroupId: uuid(),
  },
  (t) => [
    ...detailsOf('vinyl_details', 'vinyl', t),
    enumCheck('vinyl_details_size_check', t.size, VinylSize.options),
    enumCheck('vinyl_details_speed_check', t.speed, VinylSpeed.options),
    enumCheck('vinyl_details_release_kind_check', t.releaseKind, ReleaseKind.options),
    check('vinyl_details_label_check', trimmedText(t.label, ITEM_LIMITS.text)),
    check(
      'vinyl_details_catalogue_number_check',
      trimmedText(t.catalogueNumber, ITEM_LIMITS.catalogueNumber),
    ),
    check('vinyl_details_format_notes_check', trimmedText(t.formatNotes, ITEM_LIMITS.text)),
    check('vinyl_details_country_check', sql`${t.country} ~ '^[A-Z]{2}$'`),
    check('vinyl_details_year_check', yearRange(t.year)),
    check('vinyl_details_original_year_check', yearRange(t.originalYear)),
    check(
      'vinyl_details_disc_count_check',
      sql`${t.discCount} BETWEEN 1 AND ${sql.raw(String(ITEM_LIMITS.maxDiscCount))}`,
    ),
    check(
      'vinyl_details_barcode_check',
      sql`${t.barcode} ~ ${sql.raw(`'^[0-9]{1,${ITEM_LIMITS.barcode}}$'`)}`,
    ),
    index('vinyl_details_discogs_release_id_idx').on(t.discogsReleaseId),
    index('vinyl_details_discogs_master_id_idx').on(t.discogsMasterId),
    index('vinyl_details_musicbrainz_release_id_idx').on(t.musicbrainzReleaseId),
    index('vinyl_details_musicbrainz_release_group_id_idx').on(t.musicbrainzReleaseGroupId),
  ],
);
