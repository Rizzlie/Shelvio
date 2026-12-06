import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, submit, validate } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatError, MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoDirective } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { OrganisationName, type Shelf } from '@shelvio/shared/contracts';
import { isNameTaken, type OrganisationSaveResult } from '@shelvio/web/catalog/data-access';
import { errorMessageKeys } from '@shelvio/web/shared/i18n';
import { catalogScope } from '../../catalog-scope';

export interface NewShelfData {
  /** Adds the shelf to the item's collection, or says its name is taken. */
  readonly create: (name: string) => Promise<OrganisationSaveResult>;
}

/** The contract's Zod issue codes, and a name the API says is taken, as full translation keys. */
const ERROR_KEYS: Readonly<Record<string, string>> = {
  too_small: `catalog.${marker('form.newShelf.required', undefined, 'catalog')}`,
  too_big: `catalog.${marker('form.newShelf.tooLong', undefined, 'catalog')}`,
  nameTaken: errorMessageKeys['shelf.nameTaken'],
};

/**
 * "+ Nowa półka" from the item form: one name field following the API's `OrganisationName`
 * (trimmed, 1–50 characters) and "Utwórz". A name the collection already has shows under the
 * field. Creates the shelf through `data.create`; closes with the new shelf, or with nothing when
 * given up.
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
    MatInput,
    MatLabel,
    TranslocoDirective,
  ],
  providers: [catalogScope],
  selector: 'app-new-shelf-dialog',
  templateUrl: './new-shelf-dialog.html',
})
export class NewShelfDialog {
  private readonly data = inject<NewShelfData>(MAT_DIALOG_DATA);
  private readonly dialog = inject<MatDialogRef<NewShelfDialog, Shelf>>(MatDialogRef);

  protected readonly shelfForm = form(signal({ name: '' }), (path) =>
    validate(path.name, ({ value }) => {
      const [issue] = OrganisationName.safeParse(value()).error?.issues ?? [];
      return issue && { kind: issue.code };
    }),
  );

  protected readonly errorKey = computed(() => {
    const [error] = this.shelfForm.name().errors();
    return error && (ERROR_KEYS[error.kind] ?? ERROR_KEYS['too_small']);
  });

  protected create(event: Event): void {
    event.preventDefault();
    submit(this.shelfForm, async () => {
      const shelf = await this.data.create(this.shelfForm.name().value().trim());
      if (isNameTaken(shelf)) return { kind: 'nameTaken', fieldTree: this.shelfForm.name };
      this.dialog.close(shelf);
      return undefined;
    });
  }
}
