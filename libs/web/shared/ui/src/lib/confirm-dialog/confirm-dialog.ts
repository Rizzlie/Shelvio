import { Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';

/** What a confirmation asks, already translated by the feature that asks it. */
export interface ConfirmDialogData {
  /** The question: "Odrzucić zmiany?". */
  readonly title: string;
  /** A line under it, if the question needs one: "Tej operacji nie można cofnąć.". */
  readonly message?: string;
  /** The button that keeps things as they are: "Anuluj", "Zostań". */
  readonly cancel: string;
  /** The button that goes ahead: "Usuń", "Odrzuć". */
  readonly confirm: string;
  /** Whether going ahead loses something, which colours its button as an error. */
  readonly destructive?: boolean;
}

/**
 * A question with two answers. Closes with `true` when the person goes ahead; any other way out
 * (the cancel button, Escape, a click beside it) keeps things as they are. Open it with
 * `injectConfirm()`.
 */
@Component({
  imports: [MatButton, MatDialogActions, MatDialogClose, MatDialogContent, MatDialogTitle],
  selector: 'app-confirm-dialog',
  templateUrl: './confirm-dialog.html',
  styleUrl: './confirm-dialog.scss',
})
export class ConfirmDialog {
  protected readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
}

/**
 * Asks with a `ConfirmDialog` and answers whether the person went ahead. Call in an injection
 * context; the returned function may be called later.
 */
export function injectConfirm(): (data: ConfirmDialogData) => Promise<boolean> {
  const dialog = inject(MatDialog);
  return async (data) =>
    (await firstValueFrom(
      dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, { data }).afterClosed(),
    )) === true;
}
