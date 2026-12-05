import type { SchemaPathTree } from '@angular/forms/signals';
import {
  ITEM_LIMITS,
  type ReleaseKind,
  type VinylSize,
  type VinylSpeed,
} from '@shelvio/shared/contracts';
import { longerThan, refuseUnless, wholeNumber, year } from '../form-rules';
import { choice, fromChoice, fromInteger, fromText, integer, text } from '../form-values';
import type { ItemTypeForm } from '../item-type-form';
import { VinylDetailsFields } from './vinyl-details-fields';

/** What the item form edits for a vinyl record. */
export interface VinylFormModel {
  label: string;
  catalogueNumber: string;
  country: string;
  year: string;
  originalYear: string;
  discCount: string;
  size: VinylSize | '';
  speed: VinylSpeed | '';
  releaseKind: ReleaseKind | '';
  reissue: boolean;
  formatNotes: string;
  barcode: string;
}

/** A barcode as typed, without the spaces people copy from the sleeve. */
const digitsOnly = (barcode: string) => barcode.replace(/\s/g, '');

function vinylSchema(vinyl: SchemaPathTree<VinylFormModel>): void {
  for (const field of [vinyl.label, vinyl.formatNotes]) longerThan(field, ITEM_LIMITS.text);
  longerThan(vinyl.catalogueNumber, ITEM_LIMITS.catalogueNumber);
  year(vinyl.year);
  year(vinyl.originalYear);
  wholeNumber(vinyl.discCount, ITEM_LIMITS.maxDiscCount);
  refuseUnless(vinyl.barcode, 'barcode', (typed) =>
    new RegExp(`^\\d{1,${ITEM_LIMITS.barcode}}$`).test(digitsOnly(typed)),
  );
}

/** A vinyl record in the item form: the pressing and format fields in "Szczegóły". */
export const VINYL_FORM: ItemTypeForm<'vinyl', VinylFormModel> = {
  empty: () => ({
    label: '',
    catalogueNumber: '',
    country: '',
    year: '',
    originalYear: '',
    discCount: '',
    size: '',
    speed: '',
    releaseKind: '',
    reissue: false,
    formatNotes: '',
    barcode: '',
  }),
  schema: vinylSchema,
  toRequest: (vinyl) => ({
    itemType: 'vinyl',
    vinyl: {
      label: text(vinyl.label),
      catalogueNumber: text(vinyl.catalogueNumber),
      country: text(vinyl.country),
      year: integer(vinyl.year),
      originalYear: integer(vinyl.originalYear),
      discCount: integer(vinyl.discCount),
      size: choice(vinyl.size),
      speed: choice(vinyl.speed),
      releaseKind: choice(vinyl.releaseKind),
      reissue: vinyl.reissue,
      formatNotes: text(vinyl.formatNotes),
      barcode: text(digitsOnly(vinyl.barcode)),
    },
  }),
  fromDetails: (vinyl) => ({
    label: fromText(vinyl.label),
    catalogueNumber: fromText(vinyl.catalogueNumber),
    country: fromText(vinyl.country),
    year: fromInteger(vinyl.year),
    originalYear: fromInteger(vinyl.originalYear),
    discCount: fromInteger(vinyl.discCount),
    size: fromChoice(vinyl.size),
    speed: fromChoice(vinyl.speed),
    releaseKind: fromChoice(vinyl.releaseKind),
    reissue: vinyl.reissue,
    formatNotes: fromText(vinyl.formatNotes),
    barcode: fromText(vinyl.barcode),
  }),
  details: VinylDetailsFields,
};
