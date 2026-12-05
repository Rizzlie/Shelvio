import { Component, input } from '@angular/core';
import { type FieldTree, FormField } from '@angular/forms/signals';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatOption } from '@angular/material/core';
import { MatError, MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatSelect } from '@angular/material/select';
import { TranslocoDirective } from '@jsverse/transloco';
import { ReleaseKind, VinylSpeed } from '@shelvio/shared/contracts';
import { CodeField } from '../../code-field/code-field';
import { COUNTRY_OPTIONS } from '../../code-options';
import {
  formErrorKey,
  RELEASE_KIND_KEYS,
  VINYL_SIZE_TEXT,
  VINYL_SIZES,
  VINYL_SPEED_TEXT,
} from '../../labels';
import type { ItemTypeFields } from '../item-type-form';
import type { VinylFormModel } from './vinyl-form';

/**
 * A vinyl record's "Szczegóły" (UI brief 3.5): Wytwórnia, Nr katalogowy, Kraj (searchable), Rok
 * tłoczenia, Rok pierwszego wydania, Liczba płyt, Rozmiar and Prędkość (segmented), Rodzaj,
 * Reedycja, Uwagi o formacie and Kod kreskowy.
 */
@Component({
  imports: [
    CodeField,
    FormField,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatCheckbox,
    MatError,
    MatFormField,
    MatInput,
    MatOption,
    MatSelect,
    TranslocoDirective,
  ],
  selector: 'app-vinyl-details-fields',
  templateUrl: './vinyl-details-fields.html',
  styleUrls: ['../item-form-controls.scss'],
})
export class VinylDetailsFields implements ItemTypeFields<VinylFormModel> {
  readonly form = input.required<FieldTree<VinylFormModel>>();

  protected readonly sizes = VINYL_SIZES;
  protected readonly sizeText = VINYL_SIZE_TEXT;
  protected readonly speeds = VinylSpeed.options;
  protected readonly speedText = VINYL_SPEED_TEXT;
  protected readonly releaseKinds = ReleaseKind.options;
  protected readonly releaseKindKeys = RELEASE_KIND_KEYS;
  protected readonly countries = COUNTRY_OPTIONS;
  protected readonly errorKey = formErrorKey;
}
