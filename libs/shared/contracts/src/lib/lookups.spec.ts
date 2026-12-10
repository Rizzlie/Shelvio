import { candidateRef, parseCandidateRef } from './candidate-ref';
import { searchRequestFor } from './lookups';

describe('candidate references', () => {
  it('name a source and its record, and nothing else', () => {
    expect(parseCandidateRef(candidateRef('discogs', '249504'))).toEqual({
      source: 'discogs',
      sourceId: '249504',
    });
    expect(parseCandidateRef('google:abc')).toBeNull();
    expect(parseCandidateRef('bn:a/b')).toBeNull();
    expect(parseCandidateRef('bn:')).toBeNull();
  });
});

describe('searchRequestFor', () => {
  it.each([
    ['book', '978-83-08-04918-1', { code: '978-83-08-04918-1' }],
    ['book', '83 08 04918 X', { code: '83 08 04918 X' }],
    ['book', 'Księgi Jakubowe', { query: 'Księgi Jakubowe' }],
    ['vinyl', ' 5901234 123457 ', { code: '5901234 123457' }],
    ['vinyl', '590-1234', { query: '590-1234' }],
    ['vinyl', 'Komeda Astigmatic', { query: 'Komeda Astigmatic' }],
  ] as const)('reads %s input "%s" as %o', (itemType, typed, expected) => {
    expect(searchRequestFor(itemType, typed)).toEqual({ itemType, ...expected });
  });
});
