import { normaliseGenreText, suggestGenres } from './genre-suggestions';

describe('suggestGenres', () => {
  describe('Discogs', () => {
    it.each([
      ['a broad genre on its own', ['Jazz'], ['Hard Bop'], ['jazz']],
      ['each of several genres', ['Funk / Soul', 'Hip Hop'], [], ['funk-soul', 'hip-hop']],
      ['a deciding style instead of Rock', ['Rock'], ['Heavy Metal'], ['metal']],
      [
        'Rock as well, beside a plainly rock style',
        ['Rock'],
        ['Heavy Metal', 'Hard Rock'],
        ['metal', 'rock'],
      ],
      ['punk from a punk style', ['Rock'], ['Punk', 'Oi'], ['punk']],
      ['Rock alone with plainly rock styles', ['Rock'], ['Hard Rock', 'Prog Rock'], ['rock']],
      [
        'folk for "Folk, World, & Country" without a deciding style',
        ['Folk, World, & Country'],
        ['Ballad'],
        ['folk'],
      ],
      ['world from a regional style', ['Folk, World, & Country'], ['Celtic'], ['world']],
      ['country from Bluegrass', ['Folk, World, & Country'], ['Bluegrass'], ['country']],
      [
        'a style deciding only within its own genre',
        ['Rock', 'Folk, World, & Country'],
        ['Country'],
        ['rock', 'country'],
      ],
      ['spoken word for Non-Music', ['Non-Music'], ['Audiobook'], ['spoken-word']],
      ['nothing for styles without a genre', [], ['Heavy Metal'], []],
    ])('suggests %s', (_, genres, styles, slugs) => {
      expect(suggestGenres('discogs', { genres, styles }).slugs).toEqual(slugs);
    });

    it('drops and reports a genre it does not know, never a style', () => {
      expect(
        suggestGenres('discogs', { genres: ['Jazz', 'Polka Fusion'], styles: ['Unheard Of'] }),
      ).toEqual({ slugs: ['jazz'], unmatched: ['Polka Fusion'] });
    });
  });

  describe('MusicBrainz', () => {
    it('maps genres by exact name, each slug once, ignoring case', () => {
      expect(
        suggestGenres('musicbrainz', { genres: ['Heavy Metal', 'thrash metal', 'hard rock'] }),
      ).toEqual({ slugs: ['metal', 'rock'], unmatched: [] });
    });

    it('drops and reports a genre it does not know, matching no part of a name', () => {
      expect(suggestGenres('musicbrainz', { genres: ['polish', 'rock opera'] })).toEqual({
        slugs: [],
        unmatched: ['polish', 'rock opera'],
      });
    });
  });

  describe('Open Library', () => {
    it.each([
      ['an English subject', 'Science fiction', ['science-fiction']],
      ['a Polish subject without its diacritics', 'Powieść fantastyczna', ['fantasy']],
      ['a keyword at a word start only', 'Fiction, fantasy, general', ['fantasy']],
      ['a Polish keyword', 'Kryminał polski', ['crime-thriller']],
      [
        'several genres from one subject',
        'Biography & Autobiography / History',
        ['biography', 'history'],
      ],
      ['historical fiction, not history', 'Fiction, historical, general', ['historical-fiction']],
      ['nothing from a keyword inside a word', 'Artemis (Imaginary place)', []],
    ])('reads %s', (_, subject, slugs) => {
      expect(suggestGenres('openlibrary', { subjects: [subject] }).slugs).toEqual(slugs);
    });

    it('drops and reports subjects no rule matches', () => {
      expect(
        suggestGenres('openlibrary', { subjects: ['Science fiction', 'Fiction', 'Arrakis'] }),
      ).toEqual({ slugs: ['science-fiction'], unmatched: ['Fiction', 'Arrakis'] });
    });
  });

  it.each(['bn', 'eisbn'] as const)(
    'has no table for %s yet: everything is unmatched',
    (source) => {
      expect(suggestGenres(source, { subjects: ['Powieść fantastyczna'] })).toEqual({
        slugs: [],
        unmatched: ['Powieść fantastyczna'],
      });
    },
  );
});

describe('normaliseGenreText', () => {
  it('lowercases, strips diacritics (ł too) and turns punctuation into single spaces', () => {
    expect(normaliseGenreText(' Łódź — Powieść, polska (XX w.) ')).toBe('lodz powiesc polska xx w');
  });
});
