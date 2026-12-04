import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { type FieldTree, FormField } from '@angular/forms/signals';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatOption } from '@angular/material/core';
import {
  MatDatepicker,
  MatDatepickerInput,
  MatDatepickerToggle,
} from '@angular/material/datepicker';
import { MatError, MatFormField, MatHint, MatSuffix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatSelect } from '@angular/material/select';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { TranslocoDirective } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import {
  Binding,
  ITEM_LIMITS,
  ItemType,
  normaliseIsbn,
  OwnershipStatus,
  Priority,
  ReleaseKind,
  VinylSpeed,
} from '@shelvio/shared/contracts';
import { hyphenateIsbn } from '@shelvio/web/shared/formatting/isbn';
import { CodeField } from '../code-field/code-field';
import { COUNTRY_OPTIONS, LANGUAGE_OPTIONS } from '../code-options';
import {
  BINDING_KEYS,
  CONSUMED_KEYS,
  formErrorKey,
  ITEM_TYPE_KEYS,
  OWNERSHIP_STATUS_KEYS,
  PRIORITY_KEYS,
  RELEASE_KIND_KEYS,
  VINYL_SIZE_TEXT,
  VINYL_SIZES,
  VINYL_SPEED_TEXT,
} from '../labels';
import type { ItemFormModel } from './item-form-model';

/** The form's sections, in order, as the sticky index lists them (UI brief 3.5). */
const SECTIONS = [
  { id: 'basics', key: marker('form.sections.basics', undefined, 'catalog') },
  { id: 'details', key: marker('form.sections.details', undefined, 'catalog') },
  { id: 'status', key: marker('form.sections.status', undefined, 'catalog') },
  { id: 'purchase', key: marker('form.sections.purchase', undefined, 'catalog') },
  { id: 'notes', key: marker('form.sections.notes', undefined, 'catalog') },
] as const;

type SectionId = (typeof SECTIONS)[number]['id'];

/** Each section's number beside its heading, from its place in the index. */
const SECTION_NUMBERS = Object.fromEntries(
  SECTIONS.map(({ id }, index) => [id, index + 1]),
) as Record<SectionId, number>;

/** Whether a form value counts as filled in: text with something in it, a ticked box. */
const isFilled = (value: unknown): boolean =>
  typeof value === 'string' ? value.trim() !== '' : value === true || value instanceof Date;

/** Stars a rating can have. */
const STARS = [1, 2, 3, 4, 5] as const;

/**
 * The item form's sections over a form built from `ItemFormModel` and `itemFormSchema`: one
 * scrolling page with a sticky section index on wide screens that marks the section in view.
 * The page around it owns the form, the save bar and what saving does. Credits, organisation
 * and the photo join with their tickets.
 */
@Component({
  imports: [
    CodeField,
    FormField,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatCheckbox,
    MatDatepicker,
    MatDatepickerInput,
    MatDatepickerToggle,
    MatError,
    MatFormField,
    MatHint,
    MatIcon,
    MatIconButton,
    MatInput,
    MatOption,
    MatSelect,
    MatSlideToggle,
    MatSuffix,
    TranslocoDirective,
  ],
  selector: 'app-item-form-fields',
  templateUrl: './item-form-fields.html',
  styleUrl: './item-form-fields.scss',
})
export class ItemFormFields {
  readonly form = input.required<FieldTree<ItemFormModel>>();

  protected readonly sections = SECTIONS;
  protected readonly numbers = SECTION_NUMBERS;
  protected readonly stars = STARS;
  protected readonly itemTypes = ItemType.options;
  protected readonly itemTypeKeys = ITEM_TYPE_KEYS;
  protected readonly ownershipStatuses = OwnershipStatus.options;
  protected readonly ownershipStatusKeys = OWNERSHIP_STATUS_KEYS;
  protected readonly priorityKeys = PRIORITY_KEYS;
  protected readonly priorities = Priority.options;
  protected readonly bindingKeys = BINDING_KEYS;
  protected readonly bindings = Binding.options;
  protected readonly releaseKindKeys = RELEASE_KIND_KEYS;
  protected readonly releaseKinds = ReleaseKind.options;
  protected readonly sizes = VINYL_SIZES;
  protected readonly sizeText = VINYL_SIZE_TEXT;
  protected readonly speeds = VinylSpeed.options;
  protected readonly speedText = VINYL_SPEED_TEXT;
  protected readonly consumedKeys = CONSUMED_KEYS;
  protected readonly languages = LANGUAGE_OPTIONS;
  protected readonly countries = COUNTRY_OPTIONS;
  protected readonly notesLimit = ITEM_LIMITS.notes;
  protected readonly errorKey = formErrorKey;

  protected readonly model = computed(() => this.form()().value());

  /** The ISBN-13 a typed ISBN-10 or hyphenated ISBN will be stored as, when it differs. */
  protected readonly convertedIsbn = computed(() => {
    const typed = this.model().book.isbn.trim();
    const isbn13 = normaliseIsbn(typed);
    return isbn13 && isbn13 !== typed ? hyphenateIsbn(isbn13) : undefined;
  });

  /**
   * The sections the index ticks: something in them is filled in and none of their fields has an
   * error. Status always is (it starts as Mam); Zakup counts only for Mam.
   */
  protected readonly done = computed<Record<SectionId, boolean>>(() => {
    const form = this.form();
    const model = this.model();
    const details = model.itemType === 'book' ? form.book : form.vinyl;
    const owned = model.ownershipStatus === 'owned';
    return {
      basics: isFilled(model.title) && form.title().valid(),
      details: Object.values(model[model.itemType]).some(isFilled) && details().valid(),
      status: form.ownershipStatus().valid(),
      purchase:
        owned && (isFilled(model.price) || isFilled(model.purchaseDate)) && form.price().valid(),
      notes: isFilled(model.notes) && form.notes().valid(),
    };
  });

  /** The section in view, marked in the index. */
  protected readonly current = signal<SectionId>('basics');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const observer = new IntersectionObserver(
        (entries) => {
          const visible = entries.find((entry) => entry.isIntersecting);
          if (visible) this.current.set(visible.target.id.replace('section-', '') as SectionId);
        },
        // A section counts as current while it crosses the upper third of the viewport.
        { rootMargin: '0px 0px -66% 0px' },
      );
      this.host.nativeElement.querySelectorAll('section').forEach((s) => observer.observe(s));
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  protected goTo(id: SectionId): void {
    this.host.nativeElement
      .querySelector(`#section-${id}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /** Sets the rating from the stars, which no `[formField]` marks as changed, so this does. */
  protected rate(stars: number): void {
    const rating = this.form().rating();
    rating.value.set(stars);
    rating.markAsDirty();
  }
}
