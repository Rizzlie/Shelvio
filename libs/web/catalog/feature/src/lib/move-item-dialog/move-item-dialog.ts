import { Component, inject, signal } from '@angular/core';
import { form, FormField, required, submit } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatError, MatFormField, MatLabel } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoDirective } from '@jsverse/transloco';
import type { Collection, Item, MoveItem } from '@shelvio/shared/contracts';
import { firstValueFrom } from 'rxjs';
import { catalogScope } from '../catalog-scope';

/** What the "Przenieś" dialog is opened with. */
export interface MoveItemDialogData {
  /** The item to move, for its title. */
  readonly item: Item;
  /** The collections it may go to, in the order to offer them; never empty. */
  readonly targets: readonly Collection[];
  /** Moves the item to the chosen collection; a failure keeps the dialog open. */
  readonly save: (request: MoveItem) => Promise<Item>;
}

/**
 * "Przenieś" (UI brief 3.7): the target collections it is given, the note "Półka zostanie
 * wyczyszczona, tagi zostaną dopasowane po nazwie.", "Anuluj" / "Przenieś". It knows no store: the
 * opener hands it the targets and `save`, like the "Mam to!" dialog. Closes with the moved item,
 * or with nothing when given up. Open it with `injectMoveItem()`.
 */
@Component({
  imports: [
    FormField,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatError,
    MatFormField,
    MatLabel,
    MatOption,
    MatSelect,
    TranslocoDirective,
  ],
  providers: [catalogScope],
  selector: 'app-move-item-dialog',
  templateUrl: './move-item-dialog.html',
  styleUrl: './move-item-dialog.scss',
})
export class MoveItemDialog {
  protected readonly data = inject<MoveItemDialogData>(MAT_DIALOG_DATA);
  private readonly dialog = inject<MatDialogRef<MoveItemDialog, Item>>(MatDialogRef);

  protected readonly targetForm = form(signal(''), (path) => required(path));

  protected save(event: Event): void {
    event.preventDefault();
    void submit(this.targetForm, async () => {
      this.dialog.close(await this.data.save({ collectionId: this.targetForm().value() }));
    });
  }
}

/**
 * Asks with a `MoveItemDialog` and answers with the moved item, or `undefined` when the person
 * gave up. Call in an injection context; the returned function may be called later.
 */
export function injectMoveItem(): (data: MoveItemDialogData) => Promise<Item | undefined> {
  const dialog = inject(MatDialog);
  return (data) =>
    firstValueFrom(
      dialog.open<MoveItemDialog, MoveItemDialogData, Item>(MoveItemDialog, { data }).afterClosed(),
    );
}
