import { Component, computed, inject, Injector, input } from '@angular/core';
import type { FieldTree } from '@angular/forms/signals';
import { MatOption } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatSelect, type MatSelectChange } from '@angular/material/select';
import { TranslocoDirective } from '@jsverse/transloco';
import type { Shelf } from '@shelvio/shared/contracts';
import { OrganisationStore } from '@shelvio/web/catalog/data-access';
import { firstValueFrom } from 'rxjs';
import { NewShelfDialog } from './new-shelf-dialog';

/** The option that opens "Nowa półka" instead of choosing a shelf. */
const NEW_SHELF = '+new';

/**
 * "Półka" (UI brief 3.5 section 6): a select over the collection's shelves with "Bez półki"
 * first and "+ Nowa półka" last, which adds a shelf in a dialog and chooses it. The value is the
 * shelf's id, `''` for none. The shelves come from the `OrganisationStore` the item form
 * provides, which the dialog adds to as well.
 */
@Component({
  imports: [MatFormField, MatIcon, MatOption, MatSelect, TranslocoDirective],
  selector: 'app-shelf-field',
  templateUrl: './shelf-field.html',
  styleUrl: '../item-form-controls.scss',
})
export class ShelfField {
  readonly shelf = input.required<FieldTree<string>>();

  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly organisation = inject(OrganisationStore);

  protected readonly shelves = computed(() => this.organisation.shelves() ?? []);
  protected readonly value = computed(() => this.shelf()().value());
  protected readonly newShelf = NEW_SHELF;

  protected async choose({ value, source }: MatSelectChange<string>): Promise<void> {
    if (value !== NEW_SHELF) {
      this.set(value);
      return;
    }
    // Keep the shelf chosen so far while "Nowa półka" is open, and if it is given up.
    source.value = this.value();
    const created = await firstValueFrom(
      this.dialog
        // The field's injector, so the dialog adds to the form's `OrganisationStore`.
        .open<NewShelfDialog, void, Shelf>(NewShelfDialog, {
          injector: this.injector,
          width: '28rem',
        })
        .afterClosed(),
    );
    if (created) this.set(created.id);
  }

  /** Chooses a shelf, which no `[formField]` marks as changed, so this does. */
  private set(id: string): void {
    const shelf = this.shelf()();
    shelf.value.set(id);
    shelf.markAsDirty();
  }
}
