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
  templateUrl: './new-collection-dialog.html',
  styleUrl: './new-collection-dialog.scss',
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
