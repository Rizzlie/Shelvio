import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, submit } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import {
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatError, MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { Router } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { collectionLink, CollectionsStore } from '@shelvio/web/collections/data-access';
import { nameErrorKey, validCollectionName } from './collection-name';
import { collectionsScope } from './collections-scope';

/**
 * "Nowa kolekcja": one "Nazwa" field and "Utwórz". The new collection opens at once, empty, so
 * its first item is one click away.
 */
@Component({
  imports: [
    FormField,
    MatButton,
    MatDialogActions,
    MatDialogContent,
    MatDialogTitle,
    MatError,
    MatFormField,
    MatInput,
    MatLabel,
    TranslocoDirective,
  ],
  providers: [collectionsScope],
  selector: 'app-new-collection-dialog',
  template: `
    <form *transloco="let t" (submit)="create($event)">
      <h2 mat-dialog-title>{{ t('collections.newDialog.title') }}</h2>
      <mat-dialog-content>
        <mat-form-field>
          <mat-label>{{ t('collections.newDialog.name') }}</mat-label>
          <input matInput [formField]="newCollection.name" />
          @if (nameError(); as key) {
            <mat-error>{{ t(key) }}</mat-error>
          }
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions>
        <button mat-button type="button" (click)="dialog.close()">
          {{ t('shared.actions.cancel') }}
        </button>
        <button mat-flat-button type="submit" [disabled]="newCollection().submitting()">
          {{ t('collections.newDialog.create') }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    mat-form-field {
      width: 100%;
    }
  `,
})
export class NewCollectionDialog {
  protected readonly dialog = inject(MatDialogRef<NewCollectionDialog>);
  private readonly collections = inject(CollectionsStore);
  private readonly router = inject(Router);

  protected readonly newCollection = form(signal({ name: '' }), (path) =>
    validCollectionName(path.name),
  );

  protected readonly nameError = computed(() => nameErrorKey(this.newCollection.name().errors()));

  protected create(event: Event): void {
    event.preventDefault();
    submit(this.newCollection, async () => {
      const created = await this.collections.create(this.newCollection.name().value());
      this.dialog.close();
      await this.router.navigate(collectionLink(created.id));
    });
  }
}
