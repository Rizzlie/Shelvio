import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { form, FormField, submit } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatError, MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { CollectionsStore } from '@shelvio/web/collections/data-access';
import { firstValueFrom } from 'rxjs';
import { nameErrorKey, validCollectionName } from './collection-name';
import { type DeleteCollectionData, DeleteCollectionDialog } from './delete-collection-dialog';

/** Snackbar messages, in the `collections` scope. */
const SAVED = marker('settings.general.saved', undefined, 'collections');
const DELETED = marker('settings.general.deleted', undefined, 'collections');

/**
 * The "Ogólne" tab: renaming the collection, and the danger block that deletes it once its exact
 * name is typed. A deleted collection is gone for everyone, so the person lands on the signed-in
 * landing page.
 */
@Component({
  imports: [FormField, MatButton, MatError, MatFormField, MatInput, MatLabel, TranslocoDirective],
  selector: 'app-general-settings',
  templateUrl: './general-settings.html',
  styleUrl: './general-settings.scss',
})
export class GeneralSettings {
  /** From the collection route's `:collectionId`, inherited by this tab's route. */
  readonly collectionId = input.required<string>();

  private readonly collections = inject(CollectionsStore);
  /** `CollectionFrame` renders this tab only once the collection is on the list. */
  private readonly collection = computed(() => this.collections.collection(this.collectionId()));
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);

  /** Starts from the current name, and again whenever it changes. */
  protected readonly nameForm = form(
    linkedSignal(() => ({ name: this.collection().name })),
    (path) => validCollectionName(path.name),
  );

  protected readonly nameError = computed(() => nameErrorKey(this.nameForm.name().errors()));

  protected rename(event: Event): void {
    event.preventDefault();
    submit(this.nameForm, async () => {
      await this.collections.rename(this.collection().id, this.nameForm.name().value());
      this.notify(SAVED);
    });
  }

  protected async delete(): Promise<void> {
    const { id, name } = this.collection();
    const dialog = this.dialog.open<DeleteCollectionDialog, DeleteCollectionData, boolean>(
      DeleteCollectionDialog,
      { data: { name }, width: '30rem' },
    );
    if (!(await firstValueFrom(dialog.afterClosed()))) return;
    await this.collections.remove(id);
    await this.router.navigateByUrl('/');
    this.notify(DELETED, { name });
  }

  private notify(key: string, params?: Record<string, unknown>): void {
    this.snackBar.open(this.transloco.translate(`collections.${key}`, params), undefined, {
      duration: 4000,
    });
  }
}
