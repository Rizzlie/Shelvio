import { booleanAttribute, Component, computed, inject, input } from '@angular/core';
import { MatButton, MatFabButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { ADD_ITEM_PATH, injectAddItemContext } from '@shelvio/web/catalog/data-access';
import { CollectionsStore } from '@shelvio/web/collections/data-access';
import { collectionsScope } from './collections-scope';
import { NewCollectionDialog, type NewCollectionDialogData } from './new-collection-dialog';

/**
 * "Dodaj": the top bar's button, or with `fab` the phone's floating button. It opens "Dodaj
 * pozycję" with the context of the current page (the collection it shows). A person with no
 * collection to add to is asked to create one first, and then lands on "Dodaj pozycję" with it.
 */
@Component({
  imports: [MatButton, MatFabButton, MatIcon, RouterLink, TranslocoDirective],
  providers: [collectionsScope],
  selector: 'app-add-item-button',
  templateUrl: './add-item-button.html',
})
export class AddItemButton {
  /** The phone's floating action button instead of the top bar's button. */
  readonly fab = input(false, { transform: booleanAttribute });

  private readonly collections = inject(CollectionsStore);
  private readonly dialog = inject(MatDialog);

  protected readonly addPath = ADD_ITEM_PATH;
  protected readonly context = injectAddItemContext();
  /** Known to have nowhere to add to; while the list loads, "Dodaj pozycję" decides. */
  protected readonly needsCollection = computed(
    () => this.collections.loaded() && this.collections.addTargets().length === 0,
  );

  protected createCollectionFirst(): void {
    const data: NewCollectionDialogData = { then: 'add' };
    this.dialog.open(NewCollectionDialog, { width: '28rem', data });
  }
}
