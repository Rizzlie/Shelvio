import { Component, computed, input } from '@angular/core';
import { type FieldTree, FormField } from '@angular/forms/signals';
import { MatOption } from '@angular/material/core';
import { MatError, MatFormField, MatHint } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatSelect } from '@angular/material/select';
import { TranslocoDirective } from '@jsverse/transloco';
import { Binding, normaliseIsbn } from '@shelvio/shared/contracts';
import { hyphenateIsbn } from '@shelvio/web/shared/formatting/isbn';
import { CodeField } from '../../code-field/code-field';
import { LANGUAGE_OPTIONS } from '../../code-options';
import { BINDING_KEYS, formErrorKey } from '../../labels';
import type { ItemTypeFields } from '../item-type-form';
import type { BookFormModel } from './book-form';

/**
 * A book's "Szczegóły" (UI brief 3.5): Wydawca, Rok, Język (searchable), Liczba stron, Seria,
 * Tom, Oprawa and ISBN, which shows the ISBN-13 it will be stored as.
 */
@Component({
  imports: [
    CodeField,
    FormField,
    MatError,
    MatFormField,
    MatHint,
    MatInput,
    MatOption,
    MatSelect,
    TranslocoDirective,
  ],
  selector: 'app-book-details-fields',
  templateUrl: './book-details-fields.html',
  styleUrls: ['../item-form-controls.scss'],
})
export class BookDetailsFields implements ItemTypeFields<BookFormModel> {
  readonly form = input.required<FieldTree<BookFormModel>>();

  protected readonly bindings = Binding.options;
  protected readonly bindingKeys = BINDING_KEYS;
  protected readonly languages = LANGUAGE_OPTIONS;
  protected readonly errorKey = formErrorKey;

  /** The ISBN-13 a typed ISBN-10 or hyphenated ISBN will be stored as, when it differs. */
  protected readonly convertedIsbn = computed(() => {
    const typed = this.form().isbn().value().trim();
    const isbn13 = normaliseIsbn(typed);
    return isbn13 && isbn13 !== typed ? hyphenateIsbn(isbn13) : undefined;
  });
}
