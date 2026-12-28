import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  type Type,
  viewChild,
} from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import { type FieldTree, FormField } from '@angular/forms/signals';
import { MatIconButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatOption } from '@angular/material/core';
import {
  MatDatepicker,
  MatDatepickerInput,
  MatDatepickerToggle,
} from '@angular/material/datepicker';
import { MatError, MatFormField, MatSuffix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatSelect } from '@angular/material/select';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { TranslocoDirective } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import {
  type DuplicatesQuery,
  type ExternalIds,
  ITEM_LIMITS,
  ItemType,
  OwnershipStatus,
  type Picture,
  Priority,
} from '@shelvio/shared/contracts';
import { DuplicateNotice } from '../duplicate-notice/duplicate-notice';
import { editionIds } from '../duplicate-notice/edition-ids';
import {
  CONSUMED_KEYS,
  formErrorKey,
  ITEM_TYPE_KEYS,
  OWNERSHIP_STATUS_KEYS,
  PRIORITY_KEYS,
} from '../labels';
import { isChosen, withRolesOf } from './credits/credit-form';
import { CreditsFields } from './credits/credits-fields';
import { isFilled } from './form-values';
import { GenresField } from './genres/genres-field';
import type { ItemFormModel } from './item-form-model';
import { ShelfField } from './organisation/shelf-field';
import { TagsField } from './organisation/tags-field';
import { PhotoField } from './photo/photo-field';
import { shownPhoto } from './photo/photo-form';
import { ITEM_TYPE_FORMS, typeIsbn13 } from './item-type-forms';

/** The form's sections, in order, as the sticky index lists them (UI brief 3.5). */
const SECTIONS = [
  { id: 'basics', key: marker('form.sections.basics', undefined, 'catalog') },
  { id: 'credits', key: marker('form.sections.credits', undefined, 'catalog') },
  { id: 'details', key: marker('form.sections.details', undefined, 'catalog') },
  { id: 'status', key: marker('form.sections.status', undefined, 'catalog') },
  { id: 'purchase', key: marker('form.sections.purchase', undefined, 'catalog') },
  { id: 'organisation', key: marker('form.sections.organisation', undefined, 'catalog') },
  { id: 'photo', key: marker('form.sections.photo', undefined, 'catalog') },
  { id: 'notes', key: marker('form.sections.notes', undefined, 'catalog') },
] as const;

type SectionId = (typeof SECTIONS)[number]['id'];

/** Each section's number beside its heading, from its place in the index. */
const SECTION_NUMBERS = Object.fromEntries(
  SECTIONS.map(({ id }, index) => [id, index + 1]),
) as Record<SectionId, number>;

/** Stars a rating can have. */
const STARS = [1, 2, 3, 4, 5] as const;

/**
 * The item form's sections over a form built from `ItemFormModel` and `itemFormSchema`: one
 * scrolling page with a sticky section index on wide screens that marks the section in view.
 * Each item type's own fields come from `ITEM_TYPE_FORMS`, shown in Podstawowe (when the type
 * has any there) and Szczegóły, which also says when the person already has or wants the edition,
 * by the ISBN typed or the releases in `externalIds`. Typ shows only while the form's schema lets it change (it
 * doesn't in "Edytuj pozycję"); switching it resets credit roles the new type doesn't credit
 * and clears the genres, which were the old type's. Organizacja offers the shelves and tags of
 * the `OrganisationStore` the page provides. Zdjęcie shows the item's cover, if it has one, and
 * the person's photo, uploaded as soon as it is chosen. The page around it owns the form, the
 * save bar, what saving does (linking the photo too) and which collection's shelves and tags to
 * offer.
 */
@Component({
  imports: [
    CreditsFields,
    DuplicateNotice,
    FormField,
    GenresField,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatDatepicker,
    MatDatepickerInput,
    MatDatepickerToggle,
    MatError,
    MatFormField,
    MatIcon,
    MatIconButton,
    MatInput,
    MatOption,
    MatSelect,
    MatSlideToggle,
    MatSuffix,
    NgComponentOutlet,
    PhotoField,
    ShelfField,
    TagsField,
    TranslocoDirective,
  ],
  selector: 'app-item-form-fields',
  templateUrl: './item-form-fields.html',
  styleUrls: ['./item-form-controls.scss', './item-form-fields.scss'],
})
export class ItemFormFields {
  readonly form = input.required<FieldTree<ItemFormModel>>();
  /** The item's cover from its code lookup, shown read-only beside the photo. */
  readonly cover = input<Picture | null>(null);
  /** The source IDs of the candidate the form was prefilled from, or of the saved item. */
  readonly externalIds = input<ExternalIds>({});
  /** The id of the item being edited, which is no duplicate of itself. */
  readonly itemId = input<string>();

  protected readonly sections = SECTIONS;
  protected readonly numbers = SECTION_NUMBERS;
  protected readonly stars = STARS;
  protected readonly itemTypes = ItemType.options;
  protected readonly itemTypeKeys = ITEM_TYPE_KEYS;
  protected readonly ownershipStatuses = OwnershipStatus.options;
  protected readonly ownershipStatusKeys = OWNERSHIP_STATUS_KEYS;
  protected readonly priorityKeys = PRIORITY_KEYS;
  protected readonly priorities = Priority.options;
  protected readonly consumedKeys = CONSUMED_KEYS;
  protected readonly notesLimit = ITEM_LIMITS.notes;
  protected readonly errorKey = formErrorKey;

  protected readonly model = computed(() => this.form()().value());

  /**
   * The chosen item type's fields components. Each takes the fields of its own type, which
   * `detailsForm` passes, so the outlet sees them only as components.
   */
  protected readonly typeForm = computed<{ details: Type<unknown>; basics?: Type<unknown> }>(
    () => ITEM_TYPE_FORMS[this.model().itemType],
  );

  /** The chosen type's fields, which its components edit. */
  protected readonly detailsForm = computed(() => this.form()[this.model().itemType]);

  /** What the duplicate check looks for: nothing until there is a valid ISBN or a release. */
  protected readonly edition = computed((): DuplicatesQuery | undefined => {
    const { itemType, [itemType]: details } = this.model();
    const ids = editionIds(typeIsbn13(itemType, details), this.externalIds());
    return ids && { ...ids, excludeItemId: this.itemId() };
  });

  /**
   * The sections the index ticks: something in them is filled in and none of their fields has an
   * error. Status always is (it starts as Mam); Zakup counts only for Mam.
   */
  protected readonly done = computed<Record<SectionId, boolean>>(() => {
    const form = this.form();
    const model = this.model();
    const owned = model.ownershipStatus === 'owned';
    return {
      basics: isFilled(model.title) && form.title().valid(),
      credits: model.credits.some(isChosen) && form.credits().valid(),
      details: Object.values(model[model.itemType]).some(isFilled) && this.detailsForm()().valid(),
      status: form.ownershipStatus().valid(),
      purchase:
        owned && (isFilled(model.price) || isFilled(model.purchaseDate)) && form.price().valid(),
      organisation: !!model.shelf || model.tags.length > 0 || model.genres.length > 0,
      photo: shownPhoto(model.photo) !== null,
      notes: isFilled(model.notes) && form.notes().valid(),
    };
  });

  /** The section in view, marked in the index. */
  protected readonly current = signal<SectionId>('basics');

  private readonly tagsField = viewChild.required(TagsField);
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

  /**
   * Waits for what the fields still have on its way (a tag being created) and tells whether the
   * form may be saved. Every page's "Zapisz" asks before it reads the form.
   */
  settled(): Promise<boolean> {
    return this.tagsField().settled();
  }

  protected goTo(id: SectionId): void {
    this.host.nativeElement
      .querySelector(`#section-${id}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /**
   * After Typ changes: a credit role the new type doesn't credit becomes its first role, and the
   * genres go, as every one of them is from the old type's list.
   */
  protected switchType(itemType: ItemType): void {
    const form = this.form();
    form.credits().value.update((credits) => withRolesOf(itemType, credits));
    form.genres().value.set([]);
  }

  /** Sets the rating from the stars, which no `[formField]` marks as changed, so this does. */
  protected rate(stars: number): void {
    const rating = this.form().rating();
    rating.value.set(stars);
    rating.markAsDirty();
  }
}
