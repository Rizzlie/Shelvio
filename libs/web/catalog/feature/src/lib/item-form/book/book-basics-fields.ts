import { Component, input } from '@angular/core';
import { type FieldTree, FormField } from '@angular/forms/signals';
import { MatError, MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoDirective } from '@jsverse/transloco';
import { formErrorKey } from '../../labels';
import type { ItemTypeFields } from '../item-type-form';
import type { BookFormModel } from './book-form';

/** What a book adds to "Podstawowe": the subtitle. */
@Component({
  imports: [FormField, MatError, MatFormField, MatInput, TranslocoDirective],
  selector: 'app-book-basics-fields',
  templateUrl: './book-basics-fields.html',
  styleUrls: ['../item-form-controls.scss'],
})
export class BookBasicsFields implements ItemTypeFields<BookFormModel> {
  readonly form = input.required<FieldTree<BookFormModel>>();

  protected readonly errorKey = formErrorKey;
}
