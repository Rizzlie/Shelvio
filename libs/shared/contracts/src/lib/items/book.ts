import * as z from 'zod';
import { ITEM_LIMITS } from './item-fields';
import { optional, optionalText, year } from './optional';

/* A book's own fields: what the person types (`BookDetailsInput`) and what is read (`BookDetails`). */

export const Binding = z.enum(['hardcover', 'paperback', 'other']);
export type Binding = z.infer<typeof Binding>;

export const BookDetailsInput = z.object({
  subtitle: optionalText(ITEM_LIMITS.text),
  publisher: optionalText(ITEM_LIMITS.text),
  year: optional(year),
  /** ISO 639-1, such as `pl`. */
  language: optional(z.string().regex(/^[a-z]{2}$/)),
  pageCount: optional(z.number().int().min(1).max(ITEM_LIMITS.maxPageCount)),
  series: optionalText(ITEM_LIMITS.text),
  /** Shown as typed: "1", "IV", "3a". */
  volumeNumber: optionalText(ITEM_LIMITS.volumeNumber),
  binding: optional(Binding),
  /**
   * ISBN-10 or ISBN-13, hyphens and spaces allowed. Stored as ISBN-13; one that isn't a valid
   * ISBN is refused with `item.invalidIsbn`.
   */
  isbn: optionalText(20),
});
export type BookDetailsInput = z.input<typeof BookDetailsInput>;

export const BookDetails = z.object({
  subtitle: z.string().nullable(),
  publisher: z.string().nullable(),
  year: z.number().int().nullable(),
  language: z.string().nullable(),
  pageCount: z.number().int().nullable(),
  series: z.string().nullable(),
  volumeNumber: z.string().nullable(),
  binding: Binding.nullable(),
  /** 13 digits, unhyphenated. */
  isbn13: z.string().nullable(),
});
export type BookDetails = z.infer<typeof BookDetails>;
