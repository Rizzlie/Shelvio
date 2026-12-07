import { booleanAttribute, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton, MatFabButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { type ActivatedRouteSnapshot, NavigationEnd, Router, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { ADD_ITEM_PATH, type AddItemContext } from '@shelvio/web/catalog/data-access';
import { CollectionsStore } from '@shelvio/web/collections/data-access';
import { filter } from 'rxjs';
import { collectionsScope } from './collections-scope';
import { NewCollectionDialog, type NewCollectionDialogData } from './new-collection-dialog';

/** The `collectionId` of the innermost route that has one: the collection on screen. */
const collectionIdOf = (route: ActivatedRouteSnapshot): string | undefined =>
  (route.firstChild && collectionIdOf(route.firstChild)) ??
  route.paramMap.get('collectionId') ??
  undefined;

/**
 * "Dodaj": the top bar's button, or with `fab` the phone's floating button. It opens "Dodaj
 * pozycję" in the collection on screen (the route's `:collectionId`; elsewhere, an item's page
 * included, "Dodaj pozycję" picks one itself). A person with no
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
  private readonly router = inject(Router);
  private readonly navigated = toSignal(
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)),
  );

  protected readonly addPath = ADD_ITEM_PATH;
  /** Where "Dodaj pozycję" starts, read again after each navigation. */
  protected readonly context = computed((): AddItemContext => {
    this.navigated();
    const collection = collectionIdOf(this.router.routerState.snapshot.root);
    return collection ? { collection } : {};
  });
  /** Known to have nowhere to add to; while the list loads, "Dodaj pozycję" decides. */
  protected readonly needsCollection = computed(
    () => this.collections.loaded() && this.collections.addTargets().length === 0,
  );

  protected createCollectionFirst(): void {
    const data: NewCollectionDialogData = { then: 'add' };
    this.dialog.open(NewCollectionDialog, { width: '28rem', data });
  }
}
