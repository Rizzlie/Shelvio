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
  template: `
    <ng-container *transloco="let t">
      <h2 mat-dialog-title>{{ t('collections.deleteDialog.title', { name: data.name }) }}</h2>
      <mat-dialog-content>
        <p>{{ t('collections.deleteDialog.warning') }}</p>
        <mat-form-field>
          <mat-label>{{ t('collections.deleteDialog.confirmLabel') }}</mat-label>
          <input matInput autocomplete="off" [formField]="confirmation.typedName" />
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions>
        <button mat-button type="button" [mat-dialog-close]="false">
          {{ t('shared.actions.cancel') }}
        </button>
        <button
          mat-flat-button
          class="danger"
          type="button"
          [disabled]="!nameMatches()"
          [mat-dialog-close]="true"
        >
          {{ t('collections.deleteDialog.confirm') }}
        </button>
      </mat-dialog-actions>
    </ng-container>
  `,
  styles: `
    mat-form-field {
      width: 100%;
    }

    .danger {
      --mat-button-filled-container-color: var(--mat-sys-error);
      --mat-button-filled-label-text-color: var(--mat-sys-on-error);
    }
  `,
})
export class DeleteCollectionDialog {
  protected readonly data = inject<DeleteCollectionData>(MAT_DIALOG_DATA);

  protected readonly confirmation = form(signal({ typedName: '' }));

  protected readonly nameMatches = computed(
    () => this.confirmation.typedName().value() === this.data.name,
  );
}
