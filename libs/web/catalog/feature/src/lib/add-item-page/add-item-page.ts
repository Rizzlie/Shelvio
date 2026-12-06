import { Location } from '@angular/common';
import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { form, FormField, required, submit } from '@angular/forms/signals';
import { MatOption } from '@angular/material/core';
import { MatError, MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatSelect } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { type Item, ItemType, OwnershipStatus } from '@shelvio/shared/contracts';
import { itemLink, ItemsClient, OrganisationStore } from '@shelvio/web/catalog/data-access';
import { CollectionsStore } from '@shelvio/web/collections/data-access';
import { ItemFormFields } from '../item-form/item-form-fields';
import { emptyItemForm, itemFormSchema, toCreateItem } from '../item-form/item-form-model';
import { ITEM_FORM_FIELD_DEFAULTS, injectScrollToFirstError } from '../item-form/item-form-page';
import { SaveBar } from '../item-form/save-bar/save-bar';
import type { HasUnsavedChanges } from '../unsaved-changes';

/**
 * The page's tabs, in order (UI brief 3.4). Szukaj and Skanuj join with tickets 11 and 21; until
 * then "Ręcznie" is the only one and always active.
 */
const TABS = [
  { id: 'manual', icon: 'edit_note', key: marker('add.manual', undefined, 'catalog') },
] as const;

type TabId = (typeof TABS)[number]['id'];

const ADDED = marker('add.added', undefined, 'catalog');
const VIEW = marker('add.view', undefined, 'catalog');

/**
 * "Dodaj pozycję" (UI brief 3.4): the header with "Do kolekcji", and for now only the "Ręcznie"
 * tab with the empty item form (Szukaj and Skanuj come with tickets 11 and 21). Query
 * parameters carry where "Dodaj" was pressed: `collection`, `itemType`, `ownershipStatus` and
 * `shelf`, which counts only in its own collection.
 * After saving, the form starts over with the type and collection kept, and a snackbar offers
 * the new item. Leaving with unsaved changes asks first (`confirmDiscard` on the route).
 */
@Component({
  imports: [
    FormField,
    ItemFormFields,
    MatError,
    MatFormField,
    MatIcon,
    MatOption,
    MatSelect,
    SaveBar,
    TranslocoDirective,
  ],
  providers: [ITEM_FORM_FIELD_DEFAULTS, OrganisationStore],
  selector: 'app-add-item-page',
  templateUrl: './add-item-page.html',
  styleUrl: './add-item-page.scss',
})
export class AddItemPage implements HasUnsavedChanges {
  /** Query parameters: the context "Dodaj" was pressed in. */
  readonly collection = input<string>();
  readonly itemType = input<string>();
  readonly ownershipStatus = input<string>();
  readonly shelf = input<string>();

  private readonly collections = inject(CollectionsStore);
  private readonly items = inject(ItemsClient);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly snackBar = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);
  private readonly scrollToFirstError = injectScrollToFirstError();

  protected readonly targets = this.collections.addTargets;
  protected readonly tabs = TABS;
  protected readonly activeTab: TabId = 'manual';

  /** "Do kolekcji": the collection from the context if it may be added to, else the first one. */
  protected readonly target = linkedSignal(() => {
    const targets = this.targets();
    return targets.find(({ id }) => id === this.collection())?.id ?? targets[0]?.id ?? '';
  });
  protected readonly targetForm = form(this.target, (path) => required(path));

  private readonly startType = computed(() => ItemType.safeParse(this.itemType()).data ?? 'book');
  private readonly startStatus = computed(
    () => OwnershipStatus.safeParse(this.ownershipStatus()).data ?? 'owned',
  );

  /** The context's shelf, when its collection is one items may be added to. */
  private readonly startShelf = computed(() =>
    this.targets().some(({ id }) => id === this.collection()) ? (this.shelf() ?? '') : '',
  );

  private readonly model = linkedSignal(() =>
    emptyItemForm(this.startType(), this.startStatus(), this.startShelf()),
  );
  protected readonly itemForm = form(this.model, itemFormSchema);

  readonly unsavedChanges = computed(() => this.itemForm().dirty());

  constructor() {
    // Organizacja offers the shelves and tags of the collection chosen in "Do kolekcji".
    inject(OrganisationStore).forCollection(this.target);
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.targetForm().markAsTouched();
    await submit(this.itemForm, async () => {
      if (!this.target()) return;
      const item = await this.items.create(this.target(), toCreateItem(this.model()));
      this.startOver();
      this.announce(item);
    });
    if (this.itemForm().invalid()) this.scrollToFirstError();
  }

  /** After "Do kolekcji" changes: the shelf and tags were the other collection's. */
  protected leaveOrganisation(): void {
    const form = this.itemForm;
    form.shelf().value.set('');
    form.tags().value.set([]);
  }

  protected cancel(): void {
    this.location.back();
  }

  /** An empty form again, of the same type and on the same shelf, for the next item. */
  private startOver(): void {
    const { itemType, shelf } = this.model();
    this.model.set(emptyItemForm(itemType, this.startStatus(), shelf));
    this.itemForm().reset();
  }

  /** "Dodano do kolekcji …" with "Zobacz", which opens the new item. */
  private announce(item: Item): void {
    const message = this.transloco.translate(`catalog.${ADDED}`, { name: item.collection.name });
    this.snackBar
      .open(message, this.transloco.translate(`catalog.${VIEW}`), { duration: 6000 })
      .onAction()
      .subscribe(() => this.router.navigate(itemLink(item.id)));
  }
}
