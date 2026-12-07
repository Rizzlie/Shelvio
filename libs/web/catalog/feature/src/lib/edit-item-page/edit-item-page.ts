import { Component, computed, inject, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import type { Item } from '@shelvio/shared/contracts';
import { itemLink } from '@shelvio/web/catalog/data-access';
import { injectOpenedItem } from '../item-frame/item-frame';
import type { HasUnsavedChanges } from '../unsaved-changes';
import { EditItemForm } from './edit-item-form';

/**
 * "Edytuj pozycję" (UI brief 3.5): the form holding the item from the route's `ItemStore`, once
 * `ItemFrame` has loaded it. After "Zapisz" and on "Anuluj" it goes back to the item's page.
 * Leaving with unsaved changes asks first (`confirmDiscard` on the route).
 */
@Component({
  imports: [EditItemForm],
  selector: 'app-edit-item-page',
  templateUrl: './edit-item-page.html',
})
export class EditItemPage implements HasUnsavedChanges {
  protected readonly item = injectOpenedItem();

  private readonly router = inject(Router);
  private readonly form = viewChild.required(EditItemForm);

  readonly unsavedChanges = computed(() => this.form().unsavedChanges());

  protected showItem({ id }: Item = this.item()): void {
    void this.router.navigate(itemLink(id));
  }
}
