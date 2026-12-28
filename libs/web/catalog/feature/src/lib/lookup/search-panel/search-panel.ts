import { Component, computed, inject, linkedSignal, model, output, signal } from '@angular/core';
import { form, FormField, maxLength } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatFormField, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { TranslocoDirective } from '@jsverse/transloco';
import {
  ItemType,
  LOOKUP_LIMITS,
  normaliseIsbn,
  type SearchCandidatesRequest,
  searchRequestFor,
} from '@shelvio/shared/contracts';
import { LookupStore, type SearchState } from '@shelvio/web/catalog/data-access';
import { ItemPicture } from '@shelvio/web/shared/ui';
import { ITEM_TYPE_ICONS, ITEM_TYPE_KEYS } from '../../labels';
import { SOURCE_NAMES } from '../../sources';
import { candidateRow } from '../candidate-row';

/** What a search asked for, as it was typed. */
const typedIn = (body: SearchCandidatesRequest): string =>
  'code' in body ? body.code : body.query;

/** A book code that can't be an ISBN: refused here, before the sources are asked. */
const invalidIsbn = (body: SearchCandidatesRequest): boolean =>
  body.itemType === 'book' && 'code' in body && normaliseIsbn(body.code) === null;

/**
 * Szukaj (UI brief 3.4): the Typ toggle and one input, searched on Enter or "Szukaj" only, then
 * "Znaleziono N wyników" in one card, then the candidates, each with its picture (a placeholder
 * until one is found), its title with year and source chips, its creators and what tells editions
 * apart (`candidateRow`); under a Discogs candidate, "Data provided by Discogs." links to its release. Its host is
 * `display: contents`, so the card, the outcome and the list sit in its parent's grid (rows 1–3).
 * A row selects the candidate in the `LookupStore` its page provides. With nothing found it says
 * so, offering "Dodaj ręcznie" (`addManually`, with what was searched), and when the sources
 * can't answer also "Spróbuj ponownie". A book code that isn't an ISBN is refused before asking.
 */
@Component({
  imports: [
    FormField,
    ItemPicture,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatFormField,
    MatIcon,
    MatInput,
    MatPrefix,
    TranslocoDirective,
  ],
  selector: 'app-search-panel',
  templateUrl: './search-panel.html',
  styleUrl: './search-panel.scss',
})
export class SearchPanel {
  /** Typ: Książka or Winyl, kept by the page across its views. */
  readonly itemType = model.required<ItemType>();
  /** "Dodaj ręcznie", with the search that found nothing: its type and its code or text. */
  readonly addManually = output<SearchCandidatesRequest>();

  protected readonly lookup = inject(LookupStore);

  /** The input: what the last search asked for when the panel opens again, empty once cleared. */
  protected readonly query = linkedSignal<
    { readonly body: SearchCandidatesRequest } | undefined,
    string
  >({
    source: this.lookup.request,
    computation: (request, previous) => (request ? (previous?.value ?? typedIn(request.body)) : ''),
  });

  protected readonly queryForm = form(this.query, (path) => maxLength(path, LOOKUP_LIMITS.query));

  /** Set when "Szukaj" was refused here: the code isn't an ISBN. */
  private readonly refused = signal(false);

  protected readonly state = computed((): SearchState =>
    this.refused() ? 'invalidIsbn' : this.lookup.state(),
  );

  protected readonly rows = computed(() =>
    this.lookup.results().map((candidate) => ({ candidate, ...candidateRow(candidate) })),
  );

  protected readonly itemTypes = ItemType.options;
  protected readonly itemTypeKeys = ITEM_TYPE_KEYS;
  protected readonly itemTypeIcons = ITEM_TYPE_ICONS;
  protected readonly sourceNames = SOURCE_NAMES;

  protected search(event: Event): void {
    event.preventDefault();
    const typed = this.query().trim();
    if (!typed) return;
    const body = searchRequestFor(this.itemType(), typed);
    this.refused.set(invalidIsbn(body));
    if (this.refused()) this.lookup.deselect();
    else this.lookup.search(body);
  }

  /** "Dodaj ręcznie": what was searched, whatever the input and Typ hold since. */
  protected addByHand(): void {
    const asked = this.lookup.request();
    if (asked) this.addManually.emit(asked.body);
  }
}
