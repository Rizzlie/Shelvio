import { Component, computed, inject, input, signal } from '@angular/core';
import type { FieldTree } from '@angular/forms/signals';
import {
  MatAutocomplete,
  type MatAutocompleteSelectedEvent,
  MatAutocompleteTrigger,
} from '@angular/material/autocomplete';
import { MatChipGrid, MatChipInput, MatChipRemove, MatChipRow } from '@angular/material/chips';
import { MatOption } from '@angular/material/core';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { TranslocoDirective } from '@jsverse/transloco';
import type { Genre, ItemType } from '@shelvio/shared/contracts';
import { GenreListStore } from '@shelvio/web/catalog/data-access';
import { matchingOptions } from '../../code-options';

/**
 * "Gatunki" (UI brief 3.5 section 6): the chosen genres as chips, and a searchable multi-select
 * over the item type's list, which loads once the field is first focused. Typing narrows the
 * list (case and diacritics ignored, prefix matches first); picking a genre adds its chip and
 * leaves it out of the list. A retired genre the item keeps shows as a chip like any other. The
 * genres a lookup suggested (`suggested`, by id) are marked "sugerowany" while they are chosen.
 */
@Component({
  imports: [
    MatAutocomplete,
    MatAutocompleteTrigger,
    MatChipGrid,
    MatChipInput,
    MatChipRemove,
    MatChipRow,
    MatFormField,
    MatIcon,
    MatOption,
    TranslocoDirective,
  ],
  selector: 'app-genres-field',
  templateUrl: './genres-field.html',
  styleUrls: ['../item-form-controls.scss', './genres-field.scss'],
  providers: [GenreListStore],
})
export class GenresField {
  readonly genres = input.required<FieldTree<Genre[]>>();
  readonly itemType = input.required<ItemType>();
  /** The ids of the genres a lookup suggested. */
  readonly suggested = input<readonly string[]>([]);

  /** What is typed to narrow the list. */
  protected readonly query = signal('');
  /** Whether the field has had focus, from when on the list is loaded. */
  protected readonly opened = signal(false);

  /** The item type, once the field has had focus: until then the list isn't asked for. */
  private readonly listType = computed(() => (this.opened() ? this.itemType() : undefined));
  private readonly genreList = inject(GenreListStore);
  protected readonly chosen = computed(() => this.genres()().value());
  protected readonly suggestedIds = computed(() => new Set(this.suggested()));
  protected readonly options = computed(() => {
    const chosen = new Set(this.chosen().map(({ id }) => id));
    return matchingOptions(
      this.genreList.genres().filter(({ id }) => !chosen.has(id)),
      this.query(),
    );
  });

  constructor() {
    this.genreList.forItemType(this.listType);
  }

  /** Adds the picked genre and empties the search, which the autocomplete filled with it. */
  protected add({ option }: MatAutocompleteSelectedEvent, search: HTMLInputElement): void {
    this.change((genres) => [...genres, option.value as Genre]);
    search.value = '';
    this.query.set('');
  }

  protected remove(genre: Genre): void {
    this.change((genres) => genres.filter(({ id }) => id !== genre.id));
  }

  /** Changes the chosen genres as the person asked, which no `[formField]` marks, so this does. */
  private change(next: (genres: Genre[]) => Genre[]): void {
    const genres = this.genres()();
    genres.value.update(next);
    genres.markAsDirty();
  }
}
