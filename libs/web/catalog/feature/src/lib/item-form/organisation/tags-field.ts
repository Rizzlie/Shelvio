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
import type { OrganisationEntry, Tag } from '@shelvio/shared/contracts';
import { isNameTaken, OrganisationStore } from '@shelvio/web/catalog/data-access';
import { matchingOptions } from '../../code-options';

/**
 * "Tagi" (UI brief 3.5 section 6): the chosen tags as chips, and an autocomplete over the
 * collection's tags, which loads once the field is first focused. Typing narrows the list (case
 * and diacritics ignored, prefix matches first); its last option, "Utwórz tag „…”", adds the
 * typed name to the collection and chooses it, unless a tag of that name, whatever its case,
 * already exists. The tags come from the `OrganisationStore` the item form's page provides.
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
  selector: 'app-tags-field',
  templateUrl: './tags-field.html',
  styleUrls: ['../item-form-controls.scss', '../genres/genres-field.scss'],
})
export class TagsField {
  readonly tags = input.required<FieldTree<Tag[]>>();

  /** What is typed to narrow the list or to name a new tag. */
  protected readonly query = signal('');

  protected readonly organisation = inject(OrganisationStore);
  private readonly list = computed(() => this.organisation.tags() ?? []);
  protected readonly chosen = computed(() => this.tags()().value());
  protected readonly options = computed(() => {
    const chosen = new Set(this.chosen().map(({ id }) => id));
    return matchingOptions(
      this.list().filter(({ id }) => !chosen.has(id)),
      this.query(),
    );
  });
  /** The name "Utwórz tag „…”" would add, while no tag has it. */
  protected readonly newName = computed(() => {
    const name = this.query().trim();
    const taken = [...this.list(), ...this.chosen()].some(
      (tag) => tag.name.toLowerCase() === name.toLowerCase(),
    );
    return name && !taken ? name : '';
  });

  /**
   * Adds the picked tag, or creates the typed one first, and empties the search, which the
   * autocomplete filled with it.
   */
  protected async add({ option }: MatAutocompleteSelectedEvent, search: HTMLInputElement) {
    const picked = option.value as OrganisationEntry | string;
    search.value = '';
    this.query.set('');
    const tag =
      typeof picked === 'string' ? await this.organisation.create('tags', picked) : picked;
    // Only when someone else added the name meanwhile: "Utwórz" isn't offered for a listed one.
    if (isNameTaken(tag)) return;
    const { id, name } = tag;
    this.change((tags) => [...tags, { id, name }]);
  }

  protected remove(tag: Tag): void {
    this.change((tags) => tags.filter(({ id }) => id !== tag.id));
  }

  /** Changes the chosen tags as the person asked, which no `[formField]` marks, so this does. */
  private change(next: (tags: Tag[]) => Tag[]): void {
    const tags = this.tags()();
    tags.value.update(next);
    tags.markAsDirty();
  }
}
