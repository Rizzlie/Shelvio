import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, submit } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatError, MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { type NavigationExtras, Router } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import type { Collection } from '@shelvio/shared/contracts';
import { ADD_ITEM_PATH } from '@shelvio/web/catalog/data-access';
import { collectionLink, CollectionsStore } from '@shelvio/web/collections/data-access';
import { nameErrorKey, validCollectionName } from './collection-name';
import { collectionsScope } from './collections-scope';

/** A navigation: router commands and their extras. */
interface Destination {
  readonly commands: readonly unknown[];
  readonly extras?: NavigationExtras;
}

/** Where the person goes once the collection exists. */
const AFTER_CREATING: Record<'open' | 'add', (collection: Collection) => Destination> = {
  /** The new, empty collection (from "+ Nowa"). */
  open: (collection) => ({ commands: collectionLink(collection.id) }),
  /** "Dodaj pozycję" with the new collection chosen (from "Dodaj" with no collection yet). */
  add: (collection) => ({
    commands: [ADD_ITEM_PATH],
    extras: { queryParams: { collection: collection.id } },
  }),
};

/** What opening the dialog may say; without data, the new collection opens. */
export interface NewCollectionDialogData {
  readonly then: keyof typeof AFTER_CREATING;
}

/**
 * "Nowa kolekcja": one "Nazwa" field and "Utwórz". The new collection opens at once, empty, so
 * its first item is one click away, or "Dodaj pozycję" opens with it chosen.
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
  private readonly data = inject<NewCollectionDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });

  protected readonly newCollection = form(signal({ name: '' }), (path) =>
    validCollectionName(path.name),
  );

  protected readonly nameError = computed(() => nameErrorKey(this.newCollection.name().errors()));

  protected create(event: Event): void {
    event.preventDefault();
    submit(this.newCollection, async () => {
      const created = await this.collections.create(this.newCollection.name().value());
      this.dialog.close();
      const { commands, extras } = AFTER_CREATING[this.data?.then ?? 'open'](created);
      await this.router.navigate(commands, extras);
    });
  }
}
