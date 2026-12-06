import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { disabled, form, submit } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import type { Item } from '@shelvio/shared/contracts';
import { itemLink, ItemsClient, OrganisationStore } from '@shelvio/web/catalog/data-access';
import { ItemFormFields } from '../item-form/item-form-fields';
import { itemFormOf, itemFormSchema, toCreateItem } from '../item-form/item-form-model';
import { ITEM_FORM_FIELD_DEFAULTS, injectScrollToFirstError } from '../item-form/item-form-page';
import { SaveBar } from '../item-form/save-bar/save-bar';
import type { HasUnsavedChanges } from '../unsaved-changes';

/**
 * "Edytuj pozycję" (UI brief 3.5): the item form holding the saved item, without Typ (an item's
 * type never changes, so the schema disables it and the form leaves it out). "Zapisz" replaces
 * every field and goes back to the item's page; "Anuluj" goes back without saving. Leaving with
 * unsaved changes asks first (`confirmDiscard` on the route).
 */
@Component({
  imports: [ItemFormFields, SaveBar, TranslocoDirective],
  providers: [ITEM_FORM_FIELD_DEFAULTS, OrganisationStore],
  selector: 'app-edit-item-page',
  templateUrl: './edit-item-page.html',
  styleUrl: './edit-item-page.scss',
})
export class EditItemPage implements HasUnsavedChanges {
  /** From the route's resolver; an inaccessible item never gets here (404 instead). */
  readonly item = input.required<Item>();

  private readonly items = inject(ItemsClient);
  private readonly router = inject(Router);
  private readonly scrollToFirstError = injectScrollToFirstError();

  private readonly model = linkedSignal(() => itemFormOf(this.item()));
  protected readonly itemForm = form(this.model, (path) => {
    itemFormSchema(path);
    disabled(path.itemType);
  });

  readonly unsavedChanges = computed(() => this.itemForm().dirty());

  constructor() {
    // Organizacja offers the shelves and tags of the item's collection.
    inject(OrganisationStore).forCollection(computed(() => this.item().collection.id));
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.itemForm, async () => {
      const item = await this.items.update(this.item().id, toCreateItem(this.model()));
      // Saved: nothing is lost by leaving now.
      this.itemForm().reset();
      await this.router.navigate(itemLink(item.id));
    });
    if (this.itemForm().invalid()) this.scrollToFirstError();
  }

  protected cancel(): void {
    this.router.navigate(itemLink(this.item().id));
  }
}
