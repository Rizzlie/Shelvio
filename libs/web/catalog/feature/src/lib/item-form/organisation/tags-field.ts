import {
  Component,
  computed,
  DestroyRef,
  ErrorHandler,
  inject,
  input,
  signal,
} from '@angular/core';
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
import { TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import type { OrganisationEntry, Tag } from '@shelvio/shared/contracts';
import { isNameTaken, OrganisationStore } from '@shelvio/web/catalog/data-access';
import { errorMessageKeys } from '@shelvio/web/shared/i18n';
import { matchingOptions } from '../../code-options';

/**
 * "Tagi" (UI brief 3.5 section 6): the chosen tags as chips, and an autocomplete over the
 * collection's tags, which loads once the field is first focused. Typing narrows the list (case
 * and diacritics ignored, prefix matches first); its last option, "Utwórz tag „…”", adds the
 * typed name to the collection and chooses it, unless a tag of that name, whatever its case,
 * already exists. The form waits for a tag being created before it saves (`settled`). The tags
 * come from the `OrganisationStore` the item form's page provides.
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
    TranslocoPipe,
  ],
  selector: 'app-tags-field',
  templateUrl: './tags-field.html',
  styleUrls: ['../item-form-controls.scss', '../genres/genres-field.scss', './tags-field.scss'],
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

  /** Why the last tag was refused, until another one is picked. */
  protected readonly error = signal<string | undefined>(undefined);

  /** The new tags on their way, each telling in the end whether it was chosen. */
  private readonly creating = new Set<Promise<boolean>>();
  private readonly errors = inject(ErrorHandler);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * Waits for the tags being created. `false` when one of them could not be chosen, or the person
   * left the form meanwhile: then the item must not be saved, as it would lack a tag they chose.
   */
  async settled(): Promise<boolean> {
    const chosen = await Promise.all(this.creating);
    return !this.destroyRef.destroyed && chosen.every(Boolean);
  }

  /**
   * Adds the picked tag, or creates the typed one first, and empties the search, which the
   * autocomplete filled with it.
   */
  protected add({ option }: MatAutocompleteSelectedEvent, search: HTMLInputElement): void {
    const picked = option.value as OrganisationEntry | string;
    search.value = '';
    this.query.set('');
    this.error.set(undefined);
    if (typeof picked !== 'string') return this.choose(picked);
    const creating = this.create(picked).finally(() => this.creating.delete(creating));
    this.creating.add(creating);
  }

  /** Creates the tag `name` and chooses it; tells whether it could. */
  private async create(name: string): Promise<boolean> {
    try {
      const tag = await this.organisation.create('tags', name);
      if (isNameTaken(tag)) {
        // Someone else added the name meanwhile: the list, asked for again, offers theirs.
        this.error.set(errorMessageKeys['tag.nameTaken']);
        this.organisation.reloadTags();
        return false;
      }
      this.choose(tag);
      return true;
    } catch (error) {
      this.errors.handleError(error);
      return false;
    }
  }

  private choose({ id, name }: Tag): void {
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
