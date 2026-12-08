import { ImageKind } from '@shelvio/shared/contracts';
import { sql } from 'drizzle-orm';
import { check, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { enumCheck, primaryId, textEnum } from '../columns';
import { users } from './identity';

/**
 * Media's images: covers and photos, each stored as a `thumb` and a `large` WebP object under a
 * fresh random key (ADR-0005). A row never changes: a replaced photo is a new image. Items point
 * at their cover and photo; an image nobody points at is swept after a day (map ticket 10). The
 * uploader only decides who may link a photo, so it is cleared when their account goes.
 */
export const images = pgTable(
  'images',
  {
    id: primaryId(),
    kind: textEnum(ImageKind.options).notNull(),
    thumbKey: text().notNull().unique('images_thumb_key_key'),
    thumbWidth: integer().notNull(),
    thumbHeight: integer().notNull(),
    largeKey: text().notNull().unique('images_large_key_key'),
    largeWidth: integer().notNull(),
    largeHeight: integer().notNull(),
    createdByUserId: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    enumCheck('images_kind_check', t.kind, ImageKind.options),
    check(
      'images_sizes_check',
      sql`${t.thumbWidth} > 0 AND ${t.thumbHeight} > 0 AND ${t.largeWidth} > 0 AND ${t.largeHeight} > 0`,
    ),
  ],
);
