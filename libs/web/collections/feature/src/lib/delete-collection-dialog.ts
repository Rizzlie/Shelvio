import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoDirective } from '@jsverse/transloco';
import { collectionsScope } from './collections-scope';

export interface DeleteCollectionData {
  readonly name: string;
}

/**
 * Confirms deleting a collection. "Usuń" turns on only once the collection's exact name is typed,
 * so nobody deletes one by accident. Closes with `true` when confirmed.
 */
@Component({
  imports: [
    FormField,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatFormField,
    MatInput,
    MatLabel,
    TranslocoDirective,
  ],
  providers: [collectionsScope],
  selector: 'app-delete-collection-dialog',
  templateUrl: './delete-collection-dialog.html',
  styleUrl: './delete-collection-dialog.scss',
})
export class DeleteCollectionDialog {
  protected readonly data = inject<DeleteCollectionData>(MAT_DIALOG_DATA);

  protected readonly confirmation = form(signal({ typedName: '' }));

  protected readonly nameMatches = computed(
    () => this.confirmation.typedName().value() === this.data.name,
  );
}
