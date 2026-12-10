import { applyEach, type SchemaPath, validate } from '@angular/forms/signals';
import {
  type CandidateCreator,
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
 * Which creator a row of "Twórcy" names: an existing creator chosen from the autocomplete, a new
 * creator ("Utwórz „…”", with an editable sort name), a creator the candidate the form was
 * prefilled from credits (matched to a creator on save), or none yet.
 */
export type CreditKind = 'existing' | 'new' | 'candidate' | 'none';

/** One row of "Twórcy"; with `kind` `none`, `name` holds what is typed into the autocomplete. */
export interface CreditFormModel {
  kind: CreditKind;
  /** The existing creator's id, or the candidate creator's `sourceKey`; `''` otherwise. */
  key: string;
  /** The chosen creator's name, the new creator's name, or what is typed so far. */
  name: string;
  /** "Nazwa do sortowania" of a new creator; `''` sorts it by its name. */
  sortName: string;
  role: CreditRole;
}

/** The roles `itemType` credits, as the role select lists them. */
export const rolesOf = (itemType: ItemType): readonly CreditRole[] => CREDIT_ROLES[itemType];

/** A new, empty row, credited in the type's first role. */
export const emptyCredit = (itemType: ItemType): CreditFormModel => ({
  kind: 'none',
  key: '',
  name: '',
  sortName: '',
  role: rolesOf(itemType)[0],
});

/** Whether the row names a creator. */
export const isChosen = (credit: CreditFormModel): boolean => credit.kind !== 'none';

/** The existing creator a row credits, if it credits one. */
export const creatorIdOf = ({ kind, key }: CreditFormModel): string | undefined =>
  kind === 'existing' ? key : undefined;

/** The saved credits as rows, for "Edytuj pozycję". */
export const creditFormOf = (credits: readonly Credit[]): CreditFormModel[] =>
  credits.map(({ creator, role }) => ({
    kind: 'existing',
    key: creator.id,
    name: creator.name,
    sortName: creator.sortName ?? '',
    role,
  }));

/** A candidate's creators as rows, for the form prefilled from it. */
export const candidateCreditForm = (creators: readonly CandidateCreator[]): CreditFormModel[] =>
  creators.map(({ name, sortName, sourceKey, role }) => ({
    kind: 'candidate',
    key: sourceKey ?? '',
    name,
    sortName: sortName ?? '',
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

/** Each kind of row as the request's credit; a row naming no creator sends none. */
const CREDIT_INPUTS: {
  readonly [K in CreditKind]: (credit: CreditFormModel) => CreditInput[];
} = {
  existing: ({ key, role }) => [{ creatorId: key, role }],
  new: ({ name, sortName, role }) => [{ newCreator: { name, sortName: text(sortName) }, role }],
  candidate: ({ name, sortName, key, role }) => [
    { candidateCreator: { name, sortName: text(sortName), sourceKey: key || null }, role },
  ],
  none: () => [],
};

/**
 * The request's credits, in the rows' order. A row with nothing typed is left out; one with
 * typed text but no choice never gets here (the schema refuses it).
 */
export const toCredits = (credits: readonly CreditFormModel[]): CreditInput[] =>
  credits.flatMap((credit) => CREDIT_INPUTS[credit.kind](credit));

/**
 * The rows' rules: typed text must become a creator (chosen or "Utwórz „…”"), and a new
 * creator's sort name fits the limit.
 */
export function creditsSchema(credits: SchemaPath<CreditFormModel[]>): void {
  applyEach(credits, (credit) => {
    validate(credit.name, ({ value, valueOf }) =>
      value().trim() && valueOf(credit.kind) === 'none' ? { kind: 'creator' } : undefined,
    );
    longerThan(credit.sortName, CREATOR_LIMITS.name);
  });
}
