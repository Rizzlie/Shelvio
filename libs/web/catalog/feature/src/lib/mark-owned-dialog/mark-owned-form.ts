import type { SchemaPathTree } from '@angular/forms/signals';
import type { Item, MarkOwnedRequest } from '@shelvio/shared/contracts';
import { formatAmount, fromIsoDate, parseAmount, toIsoDate } from '@shelvio/web/shared/formatting';
import { startOfDay } from 'date-fns';
import { refuseUnless } from '../item-form/form-rules';

/** What the "Mam to!" dialog edits. */
export interface MarkOwnedFormModel {
  /** "Cena zakupu" as typed, in złoty; `''` for none. */
  price: string;
  /** "Data zakupu"; `null` for none. */
  purchaseDate: Date | null;
}

/**
 * The dialog's start for a wanted item: the price and date it kept from an earlier "Mam" (a wanted
 * item keeps them, hidden), so saving doesn't silently drop them, and today when it kept no date.
 */
export const markOwnedFormOf = (
  { purchase }: Pick<Item, 'purchase'>,
  today: Date = new Date(),
): MarkOwnedFormModel => ({
  price: purchase?.price ? formatAmount(purchase.price.amountMinor) : '',
  purchaseDate: purchase?.date ? fromIsoDate(purchase.date) : startOfDay(today),
});

/** The dialog's rules: a typed price must be an amount the API takes. */
export function markOwnedFormSchema(path: SchemaPathTree<MarkOwnedFormModel>): void {
  refuseUnless(path.price, 'price', (typed) => parseAmount(typed) !== null);
}

/** The API's `MarkOwned` for what the dialog holds: empty fields become `null`. */
export function toMarkOwned({ price, purchaseDate }: MarkOwnedFormModel): MarkOwnedRequest {
  const amountMinor = parseAmount(price);
  return {
    purchasePrice: amountMinor === null ? null : { amountMinor, currency: 'PLN' },
    purchaseDate: purchaseDate ? toIsoDate(purchaseDate) : null,
  };
}
