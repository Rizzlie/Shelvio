import { Component, computed, input, linkedSignal, model, viewChild } from '@angular/core';
import type { FormValueControl } from '@angular/forms/signals';
import { MatAutocomplete, MatAutocompleteTrigger, MatOption } from '@angular/material/autocomplete';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { type CodeOption, codeName, matchingOptions } from '../code-options';

/** Tells each field's input apart, for its label. */
let nextId = 0;

/**
 * A searchable choice of one code (a language, a country): the person types part of the Polish
 * name and picks it from the list; the field's value is the code, `''` for none. Text that names
 * nothing is put back to the chosen name when the field is left; clearing it clears the choice.
 * The label stands above the field, like the item form's other labels. Bind it with
 * `[formField]`.
 */
@Component({
  imports: [MatAutocomplete, MatAutocompleteTrigger, MatFormField, MatInput, MatOption],
  selector: 'app-code-field',
  templateUrl: './code-field.html',
  styleUrl: './code-field.scss',
})
export class CodeField implements FormValueControl<string> {
  readonly value = model('');
  readonly touched = model(false);
  readonly label = input.required<string>();
  readonly options = input.required<readonly CodeOption[]>();

  protected readonly inputId = `code-field-${nextId++}`;

  private readonly trigger = viewChild.required(MatAutocompleteTrigger);

  /** What the input shows: the chosen name, until the person types. */
  protected readonly query = linkedSignal(() => codeName(this.options(), this.value()));
  protected readonly matches = computed(() => matchingOptions(this.options(), this.query()));
  /** What the list writes into the input for a picked code: its name. */
  protected readonly displayName = computed(() => {
    const options = this.options();
    return (code: string) => codeName(options, code);
  });

  protected choose(code: string): void {
    this.value.set(code);
    this.query.set(codeName(this.options(), code));
  }

  /** Called when the list closes and on blur outside it: settles the text against the choice. */
  protected settle(): void {
    if (this.trigger().panelOpen) return;
    this.touched.set(true);
    if (!this.query().trim()) this.value.set('');
    this.query.set(codeName(this.options(), this.value()));
  }
}
