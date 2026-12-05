import { suggestSortName } from './sort-name';

describe('suggestSortName', () => {
  it.each([
    ['Olga Tokarczuk', 'Tokarczuk, Olga'],
    ['J. R. R. Tolkien', 'Tolkien, J. R. R.'],
    ['  Stanisław   Lem ', 'Lem, Stanisław'],
    ['Homer', ''],
  ])('puts the surname first for a book author: %s → "%s"', (name, sortName) => {
    expect(suggestSortName(name, 'author')).toBe(sortName);
  });

  it('does the same for a translator', () => {
    expect(suggestSortName('Jennifer Croft', 'translator')).toBe('Croft, Jennifer');
  });

  it.each([
    ['The Beatles', 'Beatles'],
    ['the Cure', 'Cure'],
    ['Theatre of Tragedy', ''],
    ['Czesław Niemen', ''],
    ['The', ''],
  ])('drops a leading "The" for an artist: %s → "%s"', (name, sortName) => {
    expect(suggestSortName(name, 'artist')).toBe(sortName);
  });

  it('suggests nothing for an empty name', () => {
    expect(suggestSortName('   ', 'author')).toBe('');
  });
});
