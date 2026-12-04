/**
 * Letters that Unicode doesn't decompose into a base letter and a mark, mapped as Postgres'
 * `unaccent` maps them, so text folded here matches a query folded there.
 */
const UNDECOMPOSABLE: Readonly<Record<string, string>> = { ł: 'l', đ: 'd', ø: 'o', ß: 'ss' };

/** Lowercase without diacritics: "Łódź Żółć" → "lodz zolc". */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[łđøß]/g, (letter) => UNDECOMPOSABLE[letter] ?? letter);
}

/**
 * `items.search_text`: the item's searchable values, folded and joined by spaces, empty ones
 * left out. Creators' names join it with ticket 04.
 */
export const searchText = (values: readonly (string | null | undefined)[]): string =>
  values
    .filter((value): value is string => !!value)
    .map(fold)
    .join(' ');
