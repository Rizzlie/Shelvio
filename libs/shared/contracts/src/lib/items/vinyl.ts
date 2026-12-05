import * as z from 'zod';
import { ITEM_LIMITS } from './item-fields';
import { optional, optionalText, year } from './optional';

/* A vinyl record's own fields: what the person types (`VinylDetailsInput`) and what is read (`VinylDetails`). */

/** Disc diameter in inches. */
export const VinylSize = z.enum(['12', '10', '7']);
export type VinylSize = z.infer<typeof VinylSize>;

/** Revolutions per minute; `33` is 33⅓. */
export const VinylSpeed = z.enum(['33', '45', '78']);
export type VinylSpeed = z.infer<typeof VinylSpeed>;

export const ReleaseKind = z.enum(['album', 'ep', 'single', 'compilation']);
export type ReleaseKind = z.infer<typeof ReleaseKind>;

export const VinylDetailsInput = z.object({
  label: optionalText(ITEM_LIMITS.text),
  catalogueNumber: optionalText(ITEM_LIMITS.catalogueNumber),
  /** ISO 3166-1 alpha-2, such as `PL`. */
  country: optional(z.string().regex(/^[A-Z]{2}$/)),
  /** This pressing's year. */
  year: optional(year),
  /** The year of the first release. */
  originalYear: optional(year),
  discCount: optional(z.number().int().min(1).max(ITEM_LIMITS.maxDiscCount)),
  size: optional(VinylSize),
  speed: optional(VinylSpeed),
  releaseKind: optional(ReleaseKind),
  reissue: z.boolean().default(false),
  formatNotes: optionalText(ITEM_LIMITS.text),
  /** EAN or UPC: digits only. */
  barcode: optional(
    z
      .string()
      .trim()
      .regex(/^\d*$/)
      .max(ITEM_LIMITS.barcode)
      .transform((value) => value || null),
  ),
});
export type VinylDetailsInput = z.input<typeof VinylDetailsInput>;

export const VinylDetails = z.object({
  label: z.string().nullable(),
  catalogueNumber: z.string().nullable(),
  country: z.string().nullable(),
  year: z.number().int().nullable(),
  originalYear: z.number().int().nullable(),
  discCount: z.number().int().nullable(),
  size: VinylSize.nullable(),
  speed: VinylSpeed.nullable(),
  releaseKind: ReleaseKind.nullable(),
  reissue: z.boolean(),
  formatNotes: z.string().nullable(),
  barcode: z.string().nullable(),
});
export type VinylDetails = z.infer<typeof VinylDetails>;
