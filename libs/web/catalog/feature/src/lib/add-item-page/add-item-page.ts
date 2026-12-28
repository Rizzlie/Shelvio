import { Location } from '@angular/common';
import { Component, computed, inject, input, linkedSignal, signal, viewChild } from '@angular/core';
import { form, FormField, required, submit } from '@angular/forms/signals';
import { MatOption } from '@angular/material/core';
import { MatError, MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatSelect } from '@angular/material/select';
import { TranslocoDirective } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { ItemType, OwnershipStatus, type SearchCandidatesRequest } from '@shelvio/shared/contracts';
import { ItemStore, LookupStore, OrganisationStore } from '@shelvio/web/catalog/data-access';
import { CollectionsStore } from '@shelvio/web/collections/data-access';
import { ItemFormFields } from '../item-form/item-form-fields';
import {
  emptyItemForm,
  itemFormSchema,
  searchedItemForm,
  toCreateItem,
} from '../item-form/item-form-model';
import { ITEM_FORM_FIELD_DEFAULTS, injectScrollToFirstError } from '../item-form/item-form-page';
import { SaveBar } from '../item-form/save-bar/save-bar';
import { AddFromSearch } from '../lookup/add-from-search/add-from-search';
import type { HasUnsavedChanges } from '../unsaved-changes';
import { injectAnnounceAdded } from './announce-added';

/**
 * The page's tabs, in order (UI brief 3.4): Szukaj, open first, and Ręcznie. Skanuj joins with
 * ticket 21.
 */
const TABS = [
  { id: 'search', icon: 'search', key: marker('add.search', undefined, 'catalog') },
  { id: 'manual', icon: 'edit_note', key: marker('add.manual', undefined, 'catalog') },
] as const;

type TabId = (typeof TABS)[number]['id'];

/**
 * "Dodaj pozycję" (UI brief 3.4): the header with "Do kolekcji", then the tabs. Szukaj
 * (`AddFromSearch`) finds candidates in the metadata sources and saves one, as it is or edited in
 * the full form, which hides the tabs; its "Dodaj ręcznie" opens Ręcznie keeping the searched type
 * and code or text. Ręcznie is the empty item form. Query parameters carry where "Dodaj" was
 * pressed: `collection`, `itemType`, `ownershipStatus` and `shelf`, which counts only in its own
 * collection. After saving, the search or the form starts over with the type and collection kept,
 * and a snackbar offers the new item. Leaving with unsaved changes asks first (`confirmDiscard` on
 * the route).
 */
@Component({
  imports: [
    AddFromSearch,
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
  // Szukaj's search outlives its tab: back from Ręcznie, it shows what it found.
  providers: [ITEM_FORM_FIELD_DEFAULTS, LookupStore, OrganisationStore],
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
  private readonly items = inject(ItemStore);
  private readonly location = inject(Location);
  private readonly announce = injectAnnounceAdded();
  private readonly scrollToFirstError = injectScrollToFirstError();
  private readonly search = viewChild(AddFromSearch);
  private readonly fields = viewChild.required(ItemFormFields);

  protected readonly targets = this.collections.addTargets;
  protected readonly tabs = TABS;
  protected readonly tab = signal<TabId>('search');
  /** Whether Szukaj's "Edytuj szczegóły" is open: then the tabs hide. */
  protected readonly editingCandidate = signal(false);

  /** "Do kolekcji": the collection from the context if it may be added to, else the first one. */
  protected readonly target = linkedSignal(() => {
    const targets = this.targets();
    return targets.find(({ id }) => id === this.collection())?.id ?? targets[0]?.id ?? '';
  });
  protected readonly targetForm = form(this.target, (path) => required(path));

  private readonly startType = computed(() => ItemType.safeParse(this.itemType()).data ?? 'book');
  protected readonly startStatus = computed(
    () => OwnershipStatus.safeParse(this.ownershipStatus()).data ?? 'owned',
  );

  /** The context's shelf, when its collection is one items may be added to. */
  private readonly startShelf = computed(() =>
    this.targets().some(({ id }) => id === this.collection()) ? (this.shelf() ?? '') : '',
  );

  /** Szukaj's Typ, kept while the page shows Ręcznie. */
  protected readonly searchType = linkedSignal(() => this.startType());

  /** Ręcznie. Its shelf is where Szukaj's items go too. */
  private readonly model = linkedSignal(() =>
    emptyItemForm(this.startType(), this.startStatus(), this.startShelf()),
  );
  protected readonly itemForm = form(this.model, itemFormSchema);
  protected readonly currentShelf = computed(() => this.model().shelf);

  readonly unsavedChanges = computed(
    () => this.itemForm().dirty() || !!this.search()?.unsavedChanges(),
  );

  constructor() {
    // Organizacja offers the shelves and tags of the collection chosen in "Do kolekcji".
    inject(OrganisationStore).forCollection(this.target);
  }

  /** Ręcznie's "Zapisz". */
  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.askForTarget();
    await submit(this.itemForm, async () => {
      if (!this.target() || !(await this.fields().settled())) return;
      this.announce(await this.items.create(this.target(), toCreateItem(this.model())));
      this.startOver();
    });
    if (this.itemForm().invalid()) this.scrollToFirstError();
  }

  /** "Dodaj ręcznie": Ręcznie with the type and the code or text that was searched. */
  protected addManually(searched: SearchCandidatesRequest): void {
    const { shelf } = this.model();
    this.model.set(searchedItemForm(searched, this.startStatus(), shelf));
    this.tab.set('manual');
  }

  /** Shows "Najpierw utwórz kolekcję" when there is no collection to add to. */
  protected askForTarget(): void {
    this.targetForm().markAsTouched();
  }

  /** After "Do kolekcji" changes: the shelf and tags were the other collection's. */
  protected leaveOrganisation(): void {
    this.itemForm.shelf().value.set('');
    this.itemForm.tags().value.set([]);
    this.search()?.leaveOrganisation();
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
}
