import { fold, searchText } from './search-text';

describe('search text', () => {
  it('folds case and Polish diacritics, ł included', () => {
    expect(fold('Łódź, Żółć ĄĘŚĆŃ')).toBe('lodz, zolc aescn');
  });

  it('joins the filled values and leaves out empty ones', () => {
    expect(searchText(['Księgi Jakubowe', null, '', 'Wydawnictwo Literackie', undefined])).toBe(
      'ksiegi jakubowe wydawnictwo literackie',
    );
  });
});
