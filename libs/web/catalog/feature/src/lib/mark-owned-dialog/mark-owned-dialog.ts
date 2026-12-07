import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, submit } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import {
  MatDatepicker,
  MatDatepickerInput,
  MatDatepickerToggle,
} from '@angular/material/datepicker';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatError, MatFormField, MatLabel, MatSuffix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoDirective } from '@jsverse/transloco';
import type { Item, MarkOwnedRequest } from '@shelvio/shared/contracts';
import { ItemPicture } from '@shelvio/web/shared/ui';
import { firstValueFrom } from 'rxjs';
import { catalogScope } from '../catalog-scope';
import { formErrorKey } from '../labels';
import { markOwnedFormOf, markOwnedFormSchema, toMarkOwned } from './mark-owned-form';

/** What the "Mam to!" dialog is opened with. */
export interface MarkOwnedDialogData {
  /** The wanted item, for its picture, title, collection and kept purchase details. */
  readonly item: Item;
  /** Makes the item owned with the purchase details; a failure keeps the dialog open. */
  readonly save: (request: MarkOwnedRequest) => Promise<Item>;
}

/**
 * "Mam to!" (UI brief 3.2): the item's picture, title and collection, an optional "Cena zakupu"
 * in złoty and an optional "Data zakupu" (today unless the item kept one), "Anuluj" / "Zapisz".
 * Saves through `data.save`, which leaves it to the opener where the item lives (its page's store
 * now, a wishlist card in `mvp-browse`). Closes with the owned item, or with nothing when given up.
 * Open it with `injectMarkOwned()`.
 */
@Component({
  imports: [
    FormField,
    ItemPicture,
    MatButton,
    MatDatepicker,
    MatDatepickerInput,
    MatDatepickerToggle,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatError,
    MatFormField,
    MatInput,
    MatLabel,
    MatSuffix,
    TranslocoDirective,
  ],
  providers: [catalogScope],
  selector: 'app-mark-owned-dialog',
  templateUrl: './mark-owned-dialog.html',
  styleUrl: './mark-owned-dialog.scss',
})
export class MarkOwnedDialog {
  protected readonly data = inject<MarkOwnedDialogData>(MAT_DIALOG_DATA);
  private readonly dialog = inject<MatDialogRef<MarkOwnedDialog, Item>>(MatDialogRef);

  protected readonly purchaseForm = form(
    signal(markOwnedFormOf(this.data.item)),
    markOwnedFormSchema,
  );

  /** The full translation key of the price's error, if it has one. */
  protected readonly priceError = computed(() => {
    const key = formErrorKey(this.purchaseForm.price().errors());
    return key && `catalog.${key}`;
  });

  protected save(event: Event): void {
    event.preventDefault();
    void submit(this.purchaseForm, async () => {
      this.dialog.close(await this.data.save(toMarkOwned(this.purchaseForm().value())));
    });
  }
}

/**
 * Asks with a `MarkOwnedDialog` and answers with the owned item, or `undefined` when the person
 * gave up. Call in an injection context; the returned function may be called later.
 */
export function injectMarkOwned(): (data: MarkOwnedDialogData) => Promise<Item | undefined> {
  const dialog = inject(MatDialog);
  return (data) =>
    firstValueFrom(
      dialog
        .open<MarkOwnedDialog, MarkOwnedDialogData, Item>(MarkOwnedDialog, { data })
        .afterClosed(),
    );
}
