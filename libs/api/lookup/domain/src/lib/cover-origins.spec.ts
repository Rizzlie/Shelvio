import { COVER_ORIGINS, isAtOrigin } from './cover-origins';

describe('isAtOrigin', () => {
  it.each([
    'https://covers.openlibrary.org/b/id/9258700-L.jpg',
    'https://archive.org/download/l_covers_0009/l_covers_0009_25.zip/0009258700-L.jpg',
    'https://ia800100.us.archive.org/0/items/cover.jpg',
    'https://dn711103.ca.archive.org/0/items/cover.jpg',
  ])('allows %s for Open Library', (url) => {
    expect(isAtOrigin(COVER_ORIGINS.openlibrary, url)).toBe(true);
  });

  it.each([
    'http://covers.openlibrary.org/b/id/1-L.jpg',
    'https://covers.openlibrary.org:8443/b/id/1-L.jpg',
    'https://covers.openlibrary.org.evil.test/1.jpg',
    'https://covers.openlibrary.org@evil.test/1.jpg',
    'https://evil-archive.org/1.jpg',
    'https://coverartarchive.org/release/1/front',
    'http://169.254.169.254/latest/meta-data',
    'http://127.0.0.1:9000/1.jpg',
    'file:///etc/passwd',
    'not a url',
  ])('refuses %s for Open Library', (url) => {
    expect(isAtOrigin(COVER_ORIGINS.openlibrary, url)).toBe(false);
  });
});
