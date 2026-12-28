import { Component, computed, inject, input, linkedSignal, output, viewChild } from '@angular/core';
import { disabled, form, submit } from '@angular/forms/signals';
import { TranslocoDirective } from '@jsverse/transloco';
import type { Item } from '@shelvio/shared/contracts';
import { ItemStore, OrganisationStore } from '@shelvio/web/catalog/data-access';
import { ItemFormFields } from '../item-form/item-form-fields';
import { itemFormOf, itemFormSchema, toUpdateItem } from '../item-form/item-form-model';
import { type PhotoChange, photoChange } from '../item-form/photo/photo-form';
import { ITEM_FORM_FIELD_DEFAULTS, injectScrollToFirstError } from '../item-form/item-form-page';
import { SaveBar } from '../item-form/save-bar/save-bar';
import type { HasUnsavedChanges } from '../unsaved-changes';

/**
 * The form of "Edytuj pozycję" (UI brief 3.5), holding the loaded item, without Typ (an item's
 * type never changes, so the schema disables it and the form leaves it out). "Zapisz" replaces
 * every field through the route's `ItemStore`, then links a newly uploaded photo or unlinks a
 * removed one, and tells `saved`; "Anuluj" tells `cancelled`.
 */
@Component({
  imports: [ItemFormFields, SaveBar, TranslocoDirective],
  providers: [ITEM_FORM_FIELD_DEFAULTS, OrganisationStore],
  selector: 'app-edit-item-form',
  templateUrl: './edit-item-form.html',
  styleUrl: './edit-item-form.scss',
})
export class EditItemForm implements HasUnsavedChanges {
  /** The item as the store holds it. */
  readonly item = input.required<Item>();

  /** The item as the API saved it, once "Zapisz" has gone through. */
  readonly saved = output<Item>();
  readonly cancelled = output<void>();

  private readonly store = inject(ItemStore);
  private readonly scrollToFirstError = injectScrollToFirstError();
  private readonly fields = viewChild.required(ItemFormFields);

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
      if (!(await this.fields().settled())) return;
      const model = this.model();
      const change = photoChange(this.item().photo, model.photo);
      const item = await this.savePhoto(change, await this.store.update(toUpdateItem(model)));
      // Saved: nothing is lost by leaving now.
      this.itemForm().reset();
      this.saved.emit(item);
    });
    if (this.itemForm().invalid()) this.scrollToFirstError();
  }

  /** Links or unlinks the photo after the fields are saved, answering with the final item. */
  private savePhoto(change: PhotoChange, updated: Item): Promise<Item> {
    if (change === 'keep') return Promise.resolve(updated);
    return change === 'remove' ? this.store.removePhoto() : this.store.setPhoto(change.set);
  }
}
