import { normaliseIsbn } from './isbn';

describe('normaliseIsbn', () => {
  it.each([
    ['9788308049181', '9788308049181'],
    ['978-83-08-04918-1', '9788308049181'],
    [' 978 83 08 04918 1 ', '9788308049181'],
    ['9791032305690', '9791032305690'],
  ])('keeps the valid ISBN-13 %j as %s', (typed, stored) => {
    expect(normaliseIsbn(typed)).toBe(stored);
  });

  it.each([
    ['8308049184', '9788308049181'],
    ['83-08-04918-4', '9788308049181'],
    ['0-8044-2957-X', '9780804429573'],
    ['080442957x', '9780804429573'],
  ])('converts the ISBN-10 %j to %s', (typed, stored) => {
    expect(normaliseIsbn(typed)).toBe(stored);
  });

  it.each([
    ['9788308049182', 'wrong ISBN-13 check digit'],
    ['8308049185', 'wrong ISBN-10 check digit'],
    ['X308049184', 'X before the last place'],
    ['5901234123457', 'an EAN that is not an ISBN'],
    ['97883080491', 'too short'],
    ['abc', 'not digits'],
    ['', 'empty'],
  ])('refuses %j (%s)', (typed) => {
    expect(normaliseIsbn(typed)).toBeNull();
  });
});
