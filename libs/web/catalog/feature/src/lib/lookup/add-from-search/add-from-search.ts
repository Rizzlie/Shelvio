import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, computed, effect, inject, input, model, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { form, submit } from '@angular/forms/signals';
import type {
  Candidate,
  CreateItemRequest,
  ItemType,
  OwnershipStatus,
  SearchCandidatesRequest,
} from '@shelvio/shared/contracts';
import { GenreListStore, ItemStore, LookupStore } from '@shelvio/web/catalog/data-access';
import { injectAnnounceAdded } from '../../add-item-page/announce-added';
import { ItemFormFields } from '../../item-form/item-form-fields';
import {
  type CandidateChoices,
  candidateItemForm,
  emptyItemForm,
  type ItemFormModel,
  itemFormSchema,
  suggestedGenresOf,
  toCreateItem,
} from '../../item-form/item-form-model';
import { injectScrollToFirstError } from '../../item-form/item-form-page';
import { SaveBar } from '../../item-form/save-bar/save-bar';
import { CandidatePreview } from '../candidate-preview/candidate-preview';
import { map } from 'rxjs';
import { SearchPanel } from '../search-panel/search-panel';

/** Where the preview stops being a column beside the list and becomes its own screen. */
const PHONE = '(max-width: 767.98px)';

/**
 * "Dodaj pozycję"'s Szukaj tab (UI brief 3.4): the search with its candidates, the chosen one's
 * preview beside them (its own screen on a phone), and "Edytuj szczegóły", the full form
 * prefilled from it (`editing`; its "Anuluj" returns to the preview). "Zapisz", in the preview or
 * the form, adds the item to `target` on `shelf`, says so, and starts an empty search with the
 * type kept. With no `target`, it asks for one (`noTarget`) instead. "Dodaj ręcznie" hands the
 * page the search that found nothing (`addManually`). The page provides the `LookupStore`.
 * Beside the list the preview always shows a candidate: the first one, until another is chosen.
 * The genres the full candidate suggests are saved with it, and preselected in the form.
 */
@Component({
  imports: [CandidatePreview, ItemFormFields, SaveBar, SearchPanel],
  providers: [GenreListStore],
  selector: 'app-add-from-search',
  templateUrl: './add-from-search.html',
  styleUrl: './add-from-search.scss',
})
export class AddFromSearch {
  /** "Do kolekcji"'s collection; `''` when there is none. */
  readonly target = input.required<string>();
  /** Mam / Chcę mieć as the page opened with it. */
  readonly ownershipStatus = input.required<OwnershipStatus>();
  /** The shelf a new item goes on; `''` for none. */
  readonly shelf = input.required<string>();
  /** Typ, kept by the page across its tabs. */
  readonly itemType = model.required<ItemType>();
  /** Whether "Edytuj szczegóły" is open. */
  readonly editing = model(false);

  readonly addManually = output<SearchCandidatesRequest>();
  readonly noTarget = output<void>();

  protected readonly lookup = inject(LookupStore);
  private readonly items = inject(ItemStore);
  private readonly genreList = inject(GenreListStore);
  private readonly announce = injectAnnounceAdded();
  private readonly scrollToFirstError = injectScrollToFirstError();

  /** "Edytuj szczegóły": the form prefilled from the chosen candidate. */
  private readonly candidateModel = signal<ItemFormModel>(emptyItemForm('book', 'owned'));
  protected readonly candidateForm = form(this.candidateModel, itemFormSchema);

  /** The preview's "Zapisz" on its way. */
  protected readonly saving = signal(false);
  /** The chosen candidate, once it suggests genres: their type's list is then asked for. */
  private readonly suggesting = computed(() => {
    const selected = this.lookup.selected();
    return selected?.suggestedGenres.length ? selected : undefined;
  });
  /** The genres the chosen candidate suggests, in their list's order. */
  protected readonly suggestedGenres = computed(() => {
    const candidate = this.suggesting();
    return candidate ? suggestedGenresOf(candidate, this.genreList.genres()) : [];
  });
  /**
   * Whether the chosen candidate is in full, or can't be had: then it is saved as summarised. A
   * candidate suggesting genres waits for their list too.
   */
  protected readonly candidateReady = computed(
    () =>
      (this.lookup.selected()?.detail === 'full' || !!this.lookup.candidateError()) &&
      (!this.suggesting() || this.genreList.settled()),
  );

  readonly unsavedChanges = computed(() => this.editing() && this.candidateForm().dirty());

  private readonly phone = toSignal(
    inject(BreakpointObserver)
      .observe(PHONE)
      .pipe(map((state) => state.matches)),
    { requireSync: true },
  );

  constructor() {
    this.genreList.forItemType(computed(() => this.suggesting()?.itemType));
    // On a phone the preview is a screen of its own, so it opens only when a row is chosen.
    effect(() => {
      const [first] = this.lookup.results();
      if (!this.phone() && first && !this.lookup.selectedRef()) this.lookup.select(first.ref);
    });
  }

  /** After "Do kolekcji" changes: the shelf and tags were the other collection's. */
  leaveOrganisation(): void {
    this.candidateForm.shelf().value.set('');
    this.candidateForm.tags().value.set([]);
  }

  /** The preview's "Zapisz": the candidate as it is, with the chosen status. */
  protected async saveCandidate(candidate: Candidate, status: OwnershipStatus): Promise<void> {
    this.saving.set(true);
    try {
      await this.create(toCreateItem(candidateItemForm(candidate, this.choices(status))));
    } finally {
      this.saving.set(false);
    }
  }

  /** "Edytuj szczegóły": the full form, prefilled from the candidate. */
  protected editCandidate(candidate: Candidate, status: OwnershipStatus): void {
    this.candidateModel.set(candidateItemForm(candidate, this.choices(status)));
    this.candidateForm().reset();
    this.editing.set(true);
  }

  /** "Zapisz" in the prefilled form. */
  protected async saveEdited(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.candidateForm, () => this.create(toCreateItem(this.candidateModel())));
    if (this.candidateForm().invalid()) this.scrollToFirstError();
  }

  /** The status chosen in the preview, the context's shelf and the suggested genres. */
  private choices(ownershipStatus: OwnershipStatus): CandidateChoices {
    return { ownershipStatus, shelf: this.shelf(), genres: this.suggestedGenres() };
  }

  /** Adds the item, says so, and searches again, empty, with the type kept. */
  private async create(request: CreateItemRequest): Promise<void> {
    if (!this.target()) {
      this.noTarget.emit();
      return;
    }
    this.announce(await this.items.create(this.target(), request));
    this.lookup.clear();
    this.editing.set(false);
  }
}
