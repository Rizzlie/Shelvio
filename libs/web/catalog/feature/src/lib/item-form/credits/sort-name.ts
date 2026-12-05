import { type CreditRole, normaliseCreatorName } from '@shelvio/shared/contracts';

/** A person's name with the last word first: "Olga Tokarczuk" → "Tokarczuk, Olga". */
function surnameFirst(name: string): string | null {
  const words = name.split(' ');
  if (words.length < 2) return null;
  const surname = words.pop();
  return `${surname}, ${words.join(' ')}`;
}

/** A band's or artist's name without a leading "The": "The Beatles" → "Beatles". */
function withoutThe(name: string): string | null {
  const rest = name.replace(/^the\s+/i, '');
  return rest !== name && rest ? rest : null;
}

/**
 * How each role's new creator sorts: people credited on books by surname, artists without a
 * leading "The".
 */
const SORT_NAME_RULES = {
  author: surnameFirst,
  translator: surnameFirst,
  artist: withoutThe,
} as const satisfies Record<CreditRole, (name: string) => string | null>;

/**
 * The "Nazwa do sortowania" suggested for a creator about to be created with `name` in `role`,
 * or `''` when it would sort by its name anyway. The person may change it before saving.
 */
export const suggestSortName = (name: string, role: CreditRole): string => {
  const normalised = normaliseCreatorName(name);
  return normalised ? (SORT_NAME_RULES[role](normalised) ?? '') : '';
};
