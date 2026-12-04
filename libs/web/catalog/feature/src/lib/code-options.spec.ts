import { codeName, COUNTRY_OPTIONS, LANGUAGE_OPTIONS, matchingOptions } from './code-options';

describe('code options', () => {
  it('names languages and countries in Polish, keeping former countries and unknown codes', () => {
    expect(codeName(LANGUAGE_OPTIONS, 'pl')).toBe('polski');
    expect(codeName(COUNTRY_OPTIONS, 'DE')).toBe('Niemcy');
    expect(codeName(COUNTRY_OPTIONS, 'SU')).toBe('Związek Radziecki');
    expect(codeName(COUNTRY_OPTIONS, 'YU')).toBe('Jugosławia');
    expect(codeName(COUNTRY_OPTIONS, 'DD')).toBe('Niemiecka Republika Demokratyczna');
    expect(codeName(COUNTRY_OPTIONS, 'CS')).toBe('Czechosłowacja');
    expect(codeName(COUNTRY_OPTIONS, 'QQ')).toBe('QQ');
    expect(codeName(COUNTRY_OPTIONS, null)).toBe('');
  });

  it('finds options ignoring case and diacritics, the ones starting with the query first', () => {
    const names = matchingOptions(COUNTRY_OPTIONS, 'slaw').map(({ name }) => name);
    expect(names).toEqual(['Jugosławia']);
    const starting = matchingOptions(COUNTRY_OPTIONS, 'nie').map(({ name }) => name);
    expect(starting.slice(0, 3)).toEqual([
      'Niemcy',
      'Niemiecka Republika Demokratyczna',
      expect.not.stringMatching(/^Nie/),
    ]);
    expect(matchingOptions(LANGUAGE_OPTIONS, 'POLSKI').map(({ code }) => code)).toEqual(['pl']);
    expect(matchingOptions(COUNTRY_OPTIONS, '  ')).toBe(COUNTRY_OPTIONS);
  });
});
