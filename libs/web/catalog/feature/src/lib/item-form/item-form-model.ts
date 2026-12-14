import {
  applyWhen,
  disabled,
  type SchemaPath,
  type SchemaPathTree,
  validate,
} from '@angular/forms/signals';
import {
  type Candidate,
  type CreateItemRequest,
  type Genre,
  type Item,
  ITEM_LIMITS,
  ItemType,
  type OwnershipStatus,
  type Priority,
  type SearchCandidatesRequest,
  type Tag,
  type UpdateItemRequest,
} from '@shelvio/shared/contracts';
import { formatAmount, fromIsoDate, parseAmount, toIsoDate } from '@shelvio/web/shared/formatting';
import {
  candidateCreditForm,
  type CreditFormModel,
  creditFormOf,
  creditsSchema,
  toCredits,
} from './credits/credit-form';
import { longerThan, refuseUnless } from './form-rules';
import { choice, fromChoice, fromText, text } from './form-values';
import { newPhotoId, type PhotoFormModel, photoFormOf } from './photo/photo-form';
import {
  emptyTypeModels,
  ITEM_TYPE_FORMS,
  type ItemTypeModels,
  typeModelsOf,
  typeRequest,
} from './item-type-forms';

/** What the item form edits whatever the item type. */
export interface CommonFormModel {
  itemType: ItemType;
  title: string;
  ownershipStatus: OwnershipStatus;
  priority: Priority | '';
  rating: number;
  consumed: boolean;
  price: string;
  purchaseDate: Date | null;
  notes: string;
  /** "Twórcy", in the printed order. */
  credits: CreditFormModel[];
  /** "Gatunki": whole genres, so a retired one an item keeps still shows its name. */
  genres: Genre[];
  /** The ids of the genres the candidate suggested, which "Gatunki" marks "sugerowany". */
  suggestedGenres: string[];
  /** "Półka": the shelf's id, `''` for "Bez półki". */
  shelf: string;
  /** "Tagi": whole tags, so the chips show their names. */
  tags: Tag[];
  /** "Zdjęcie": the person's photo of their copy. */
  photo: PhotoFormModel;
  /** The reference of the candidate the form was prefilled from (Szukaj); `''` when none. */
  fromCandidate: string;
}

/**
 * What the item form edits: the common fields, and each type's fields under the type's name
 * (`book`, `vinyl`). Text inputs hold strings (numbers too, so an empty field is `''` rather
 * than `0`), selects hold `''` for "none", and the rating holds `0` for no stars. `toUpdateItem`
 * and `toCreateItem` turn it into the API's bodies.
 */
export type ItemFormModel = CommonFormModel & ItemTypeModels;

/**
 * An empty form for a new item of `itemType`, Mam unless the context says Chcę mieć, on the
 * context's shelf if it has one.
 */
export const emptyItemForm = (
  itemType: ItemType,
  ownershipStatus: OwnershipStatus,
  shelf = '',
): ItemFormModel => ({
  itemType,
  title: '',
  ownershipStatus,
  priority: '',
  rating: 0,
  consumed: false,
  price: '',
  purchaseDate: null,
  notes: '',
  credits: [],
  genres: [],
  suggestedGenres: [],
  shelf,
  tags: [],
  photo: null,
  fromCandidate: '',
  ...emptyTypeModels(),
});

/** What Szukaj's preview chose for a candidate: its status, its shelf, the suggestions kept. */
export interface CandidateChoices {
  readonly ownershipStatus: OwnershipStatus;
  /** The shelf's id, `''` for "Bez półki". */
  readonly shelf: string;
  /** The suggested genres the person kept. */
  readonly genres: readonly Genre[];
}

/**
 * A new item prefilled from a candidate (Szukaj's preview and "Edytuj szczegóły"): its title, its
 * creators (matched on save) and its type's fields, with what the preview chose: the status, the
 * shelf and the suggested genres, marked as suggested. Only the fields go into the form; the
 * source's IDs follow from `fromCandidate` on save.
 */
export const candidateItemForm = (
  candidate: Candidate,
  { ownershipStatus, shelf, genres }: CandidateChoices,
): ItemFormModel => ({
  ...emptyItemForm(candidate.itemType, ownershipStatus, shelf),
  genres: [...genres],
  suggestedGenres: genres.map(({ id }) => id),
  title: candidate.title,
  credits: candidateCreditForm(candidate.creators),
  fromCandidate: candidate.ref,
  ...typeModelsOf(candidate),
});

/**
 * "Dodaj ręcznie" after a search that found nothing: an empty form of the searched type keeping
 * what was searched, a code as the book's ISBN or the record's barcode, a text as the title.
 */
export function searchedItemForm(
  searched: SearchCandidatesRequest,
  ownershipStatus: OwnershipStatus,
  shelf = '',
): ItemFormModel {
  const itemType = searched.itemType ?? 'book';
  const empty = emptyItemForm(itemType, ownershipStatus, shelf);
  if (!('code' in searched)) return { ...empty, title: searched.query };
  return itemType === 'book'
    ? { ...empty, book: { ...empty.book, isbn: searched.code } }
    : { ...empty, vinyl: { ...empty.vinyl, barcode: searched.code } };
}

/**
 * The form holding a saved item, for "Edytuj pozycję". Price and date come back whatever the
 * ownership status, so a wanted item's kept values show again when it is switched to Mam.
 */
export const itemFormOf = (item: Item): ItemFormModel => ({
  itemType: item.itemType,
  title: item.title,
  ownershipStatus: item.ownershipStatus,
  priority: fromChoice(item.priority),
  rating: item.rating ?? 0,
  consumed: item.consumed,
  price: item.purchase?.price ? formatAmount(item.purchase.price.amountMinor) : '',
  purchaseDate: item.purchase?.date ? fromIsoDate(item.purchase.date) : null,
  notes: fromText(item.notes),
  credits: creditFormOf(item.credits),
  genres: [...item.genres],
  suggestedGenres: [],
  shelf: item.shelf?.id ?? '',
  tags: [...item.tags],
  photo: photoFormOf(item.photo),
  fromCandidate: '',
  ...typeModelsOf(item),
});

/** Applies `type`'s rules to its fields, only while it is the chosen type. */
function typeSchema<T extends ItemType>(path: SchemaPathTree<ItemFormModel>, type: T): void {
  // TypeScript cannot follow a generic key into the path tree: `path[type]` is the path to
  // `ItemTypeModels[T]` by `ItemFormModel`'s definition.
  const fields = path[type] as unknown as SchemaPath<ItemTypeModels[T]>;
  applyWhen(fields, ({ valueOf }) => valueOf(path.itemType) === type, ITEM_TYPE_FORMS[type].schema);
}

/**
 * The form's rules: what the API's contract refuses, checked as the person types, so they see
 * it next to the field. Only the chosen type's fields and, for owned items, the price count.
 */
export function itemFormSchema(path: SchemaPathTree<ItemFormModel>): void {
  // A candidate's type is its source's: a book can't be saved from a record's candidate.
  disabled(path.itemType, ({ valueOf }) => valueOf(path.fromCandidate) !== '');
  validate(path.title, ({ value }) => (value().trim() ? undefined : { kind: 'required' }));
  longerThan(path.title, ITEM_LIMITS.title);
  longerThan(path.notes, ITEM_LIMITS.notes);
  creditsSchema(path.credits);
  // Saving before the photo has arrived would leave it out.
  validate(path.photo, ({ value }) =>
    value() === 'uploading' ? { kind: 'uploading' } : undefined,
  );
  applyWhen(
    path,
    ({ valueOf }) => valueOf(path.ownershipStatus) === 'owned',
    (owned) => refuseUnless(owned.price, 'price', (typed) => parseAmount(typed) !== null),
  );
  for (const type of ItemType.options) typeSchema(path, type);
}

/**
 * The API's `UpdateItem` for what the form holds: empty fields become `null`, numbers are parsed,
 * the price becomes grosze and the date `yyyy-MM-dd`. Only the chosen type's fields go. Price
 * and date go whatever the ownership status: a wanted item keeps them, hidden. The photo has
 * its own routes (`photoChange`).
 */
export function toUpdateItem(model: ItemFormModel): UpdateItemRequest {
  const amountMinor = parseAmount(model.price);
  return {
    title: model.title.trim(),
    ownershipStatus: model.ownershipStatus,
    priority: choice(model.priority),
    rating: model.rating || null,
    consumed: model.consumed,
    purchasePrice: amountMinor === null ? null : { amountMinor, currency: 'PLN' },
    purchaseDate: model.purchaseDate ? toIsoDate(model.purchaseDate) : null,
    notes: text(model.notes),
    credits: toCredits(model.credits),
    genreIds: model.genres.map(({ id }) => id),
    shelfId: model.shelf || null,
    tagIds: model.tags.map(({ id }) => id),
    ...typeRequest(model.itemType, model[model.itemType]),
  };
}

/**
 * The API's `CreateItem`: `toUpdateItem`'s fields, the photo uploaded in the form and the candidate
 * it was prefilled from.
 */
export const toCreateItem = (model: ItemFormModel): CreateItemRequest => ({
  ...toUpdateItem(model),
  photoImageId: newPhotoId(model.photo),
  fromCandidate: model.fromCandidate || null,
});

/**
 * The genres of `list` (one item type's, in its order) that a candidate suggests by slug. A slug
 * the list doesn't have (a retired genre) suggests nothing.
 */
export const suggestedGenresOf = (candidate: Candidate, list: readonly Genre[]): Genre[] =>
  list.filter(({ slug }) => candidate.suggestedGenres.includes(slug));
