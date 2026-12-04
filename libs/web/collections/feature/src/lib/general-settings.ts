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
import type { Collection } from '@shelvio/shared/contracts';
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
  template: `
    <ng-container *transloco="let t">
      <form (submit)="rename($event)">
        <mat-form-field>
          <mat-label>{{ t('collections.settings.general.name') }}</mat-label>
          <input matInput [formField]="nameForm.name" />
          @if (nameError(); as key) {
            <mat-error>{{ t(key) }}</mat-error>
          }
        </mat-form-field>
        <button mat-flat-button type="submit" [disabled]="nameForm().submitting()">
          {{ t('shared.actions.save') }}
        </button>
      </form>

      <section class="danger" aria-labelledby="delete-collection-heading">
        <h2 id="delete-collection-heading">{{ t('collections.settings.general.deleteTitle') }}</h2>
        <p>{{ t('collections.settings.general.deleteWarning') }}</p>
        <button mat-stroked-button type="button" (click)="delete()">
          {{ t('collections.settings.general.delete') }}
        </button>
      </section>
    </ng-container>
  `,
  styles: `
    :host {
      display: grid;
      gap: 40px;
      max-width: 36rem;
    }

    form {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: 8px 16px;
    }

    mat-form-field {
      flex: 1;
      min-width: 16rem;
    }

    form button {
      margin-top: 8px;
    }

    .danger {
      padding: 20px 24px;
      border: 1px solid var(--mat-sys-error);
      border-radius: var(--mat-sys-corner-medium);
    }

    .danger h2 {
      margin: 0;
      font: var(--mat-sys-title-medium);
      color: var(--mat-sys-error);
    }

    .danger p {
      margin: 8px 0 16px;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
    }

    .danger button {
      --mat-button-outlined-label-text-color: var(--mat-sys-error);
      --mat-button-outlined-outline-color: var(--mat-sys-error);
    }
  `,
})
export class GeneralSettings {
  /** From the collection route's resolver, inherited by this tab's route. */
  readonly collection = input.required<Collection>();

  private readonly collections = inject(CollectionsStore);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);

  private readonly current = computed(() => this.collections.latest(this.collection()));

  /** Starts from the current name, and again whenever it changes. */
  protected readonly nameForm = form(
    linkedSignal(() => ({ name: this.current().name })),
    (path) => validCollectionName(path.name),
  );

  protected readonly nameError = computed(() => nameErrorKey(this.nameForm.name().errors()));

  protected rename(event: Event): void {
    event.preventDefault();
    submit(this.nameForm, async () => {
      await this.collections.rename(this.current().id, this.nameForm.name().value());
      this.notify(SAVED);
    });
  }

  protected async delete(): Promise<void> {
    const { id, name } = this.current();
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
