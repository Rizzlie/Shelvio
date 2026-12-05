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
 * `items.search_text`: the item's searchable values, its credited creators' names and sort names
 * among them, folded and joined by spaces, empty ones left out.
 */
export const searchText = (values: readonly (string | null | undefined)[]): string =>
  values
    .filter((value): value is string => !!value)
    .map(fold)
    .join(' ');

/**
 * `creators.search_text`: the name and the sort name, folded, one per line, so a search matches
 * within either but never across the two.
 */
export const creatorSearchText = (name: string, sortName: string | null): string =>
  [name, sortName]
    .filter((value): value is string => !!value)
    .map(fold)
    .join('\n');
