import { applyEach, type SchemaPath, validate } from '@angular/forms/signals';
import {
  CREATOR_LIMITS,
  CREDIT_ROLES,
  type Credit,
  type CreditInput,
  type CreditRole,
  type ItemType,
} from '@shelvio/shared/contracts';
import { longerThan } from '../form-rules';
import { text } from '../form-values';

/**
 * One row of "Twórcy". A row is in one of three states: an existing creator chosen from the
 * autocomplete (`creatorId`), a new creator ("Utwórz „…”", `isNew`, with an editable sort
 * name), or neither yet, with `name` holding what is typed into the autocomplete.
 */
export interface CreditFormModel {
  /** The chosen existing creator; `''` when none. */
  creatorId: string;
  /** The chosen creator's name, the new creator's name, or what is typed so far. */
  name: string;
  /** "Nazwa do sortowania" of a new creator; `''` sorts it by its name. */
  sortName: string;
  isNew: boolean;
  role: CreditRole;
}

/** The roles `itemType` credits, as the role select lists them. */
export const rolesOf = (itemType: ItemType): readonly CreditRole[] => CREDIT_ROLES[itemType];

/** A new, empty row, credited in the type's first role. */
export const emptyCredit = (itemType: ItemType): CreditFormModel => ({
  creatorId: '',
  name: '',
  sortName: '',
  isNew: false,
  role: rolesOf(itemType)[0],
});

/** Whether the row names a creator: an existing one or a new one. */
export const isChosen = (credit: CreditFormModel): boolean => !!credit.creatorId || credit.isNew;

/** The saved credits as rows, for "Edytuj pozycję". */
export const creditFormOf = (credits: readonly Credit[]): CreditFormModel[] =>
  credits.map(({ creator, role }) => ({
    creatorId: creator.id,
    name: creator.name,
    sortName: creator.sortName ?? '',
    isNew: false,
    role,
  }));

/**
 * The rows after switching to `itemType`: a role the new type doesn't credit becomes its first
 * role (a book's translator becomes a record's artist).
 */
export const withRolesOf = (
  itemType: ItemType,
  credits: readonly CreditFormModel[],
): CreditFormModel[] =>
  credits.map((credit) =>
    rolesOf(itemType).includes(credit.role) ? credit : { ...credit, role: rolesOf(itemType)[0] },
  );

/**
 * The request's credits, in the rows' order. A row with nothing typed is left out; one with
 * typed text but no choice never gets here (the schema refuses it).
 */
export const toCredits = (credits: readonly CreditFormModel[]): CreditInput[] =>
  credits.flatMap(({ creatorId, name, sortName, isNew, role }): CreditInput[] => {
    if (creatorId) return [{ creatorId, role }];
    if (isNew) return [{ newCreator: { name, sortName: text(sortName) }, role }];
    return [];
  });

/**
 * The rows' rules: typed text must become a creator (chosen or "Utwórz „…”"), and a new
 * creator's sort name fits the limit.
 */
export function creditsSchema(credits: SchemaPath<CreditFormModel[]>): void {
  applyEach(credits, (credit) => {
    validate(credit.name, ({ value, valueOf }) =>
      value().trim() && !valueOf(credit.creatorId) && !valueOf(credit.isNew)
        ? { kind: 'creator' }
        : undefined,
    );
    longerThan(credit.sortName, CREATOR_LIMITS.name);
  });
}
