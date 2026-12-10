import { CdkDragHandle } from '@angular/cdk/drag-drop';
import { Component, computed, inject, input, output } from '@angular/core';
import { type FieldTree, FormField } from '@angular/forms/signals';
import { MatAutocomplete, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatIconButton } from '@angular/material/button';
import { MatOption, type MatOptionSelectionChange } from '@angular/material/core';
import { MatError, MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatSelect } from '@angular/material/select';
import { TranslocoDirective } from '@jsverse/transloco';
import { type Creator, type CreditRole, normaliseCreatorName } from '@shelvio/shared/contracts';
import { CreatorSuggestionsStore } from '@shelvio/web/catalog/data-access';
import { CREDIT_ROLE_KEYS, formErrorKey } from '../../../labels';
import { type CreditFormModel, type CreditKind, isChosen } from '../credit-form';
import { suggestSortName } from '../sort-name';

/** How a row shows its creator: a candidate's creator shows as a chosen one. */
const ROW_STATES = {
  existing: 'existing',
  candidate: 'existing',
  new: 'new',
  none: 'pending',
} as const satisfies Record<CreditKind, string>;

let nextRowId = 0;

/**
 * One row of "Twórcy" (UI brief 3.5): the drag handle, the creator, the role select and the
 * remove button. Until a creator is chosen the creator is an autocomplete over existing creators
 * whose last option is "Utwórz „…”"; an existing creator then shows only its name, a new one its
 * name and an editable "Nazwa do sortowania", suggested from the name and role. Must sit inside
 * a `cdkDrag` element, which the handle drags.
 */
@Component({
  imports: [
    CdkDragHandle,
    FormField,
    MatAutocomplete,
    MatAutocompleteTrigger,
    MatError,
    MatFormField,
    MatIcon,
    MatIconButton,
    MatInput,
    MatOption,
    MatSelect,
    TranslocoDirective,
  ],
  selector: 'app-credit-row',
  templateUrl: './credit-row.html',
  styleUrls: ['../../item-form-controls.scss', './credit-row.scss'],
  providers: [CreatorSuggestionsStore],
})
export class CreditRow {
  readonly credit = input.required<FieldTree<CreditFormModel>>();
  /** The roles the item's type credits. */
  readonly roles = input.required<readonly CreditRole[]>();
  /** Creators other rows already credit, left out of the suggestions. */
  readonly taken = input.required<ReadonlySet<string>>();
  readonly removed = output<void>();

  protected readonly roleKeys = CREDIT_ROLE_KEYS;
  protected readonly errorKey = formErrorKey;
  /** Ties the sort name's label to its input. */
  protected readonly sortNameId = `credit-sort-name-${++nextRowId}`;

  protected readonly model = computed(() => this.credit()().value());
  protected readonly state = computed(() => ROW_STATES[this.model().kind]);

  /** What is typed into the autocomplete, normalised as the API stores names. */
  protected readonly typed = computed(() =>
    isChosen(this.model()) ? '' : normaliseCreatorName(this.model().name),
  );
  private readonly creators = inject(CreatorSuggestionsStore);
  protected readonly suggestions = computed(() =>
    this.creators.suggestions().filter(({ id }) => !this.taken().has(id)),
  );

  constructor() {
    this.creators.forQuery(this.typed);
  }

  /** Credits the existing creator picked from the suggestions. */
  protected choose(creator: Creator, event: MatOptionSelectionChange): void {
    if (!event.isUserInput || !event.source.selected) return;
    this.credit()().value.update((credit) => ({
      ...credit,
      kind: 'existing',
      key: creator.id,
      name: creator.name,
      sortName: '',
    }));
  }

  /** "Utwórz „…”": a new creator with the typed name and a suggested sort name. */
  protected create(event: MatOptionSelectionChange): void {
    if (!event.isUserInput || !event.source.selected) return;
    const name = this.typed();
    this.credit()().value.update((credit) => ({
      ...credit,
      kind: 'new',
      key: '',
      name,
      sortName: suggestSortName(name, credit.role),
    }));
  }
}
