import { sourceLinks } from './source-links';

describe('sourceLinks', () => {
  it('is empty for an item entered by hand', () => {
    expect(sourceLinks({})).toEqual([]);
  });

  it('links the Biblioteka Narodowa record and the Open Library edition, in that order', () => {
    expect(
      sourceLinks({
        openLibrary: { editionId: 'OL26242482M', workId: 'OL893415W' },
        bn: { recordId: 'b0000006108474' },
      }),
    ).toEqual([
      {
        key: 'sources.bn',
        url: 'https://katalogi.bn.org.pl/discovery/search?query=any,contains,b0000006108474&vid=48OMNIS_NLOP:NLOP',
      },
      { key: 'sources.openlibrary', url: 'https://openlibrary.org/books/OL26242482M' },
    ]);
  });

  it('skips Open Library without an edition', () => {
    expect(sourceLinks({ openLibrary: { editionId: null, workId: 'OL893415W' } })).toEqual([]);
  });

  it('credits Discogs with the release, or else the master', () => {
    expect(sourceLinks({ discogs: { releaseId: 1563251, masterId: 34567 } })).toEqual([
      { key: 'sources.discogsCredit', url: 'https://www.discogs.com/release/1563251' },
    ]);
    expect(sourceLinks({ discogs: { releaseId: null, masterId: 34567 } })).toEqual([
      { key: 'sources.discogsCredit', url: 'https://www.discogs.com/master/34567' },
    ]);
    expect(sourceLinks({ discogs: { releaseId: null, masterId: null } })).toEqual([]);
  });

  it('links the MusicBrainz release, not the release group', () => {
    const releaseId = '0b8c9a2e-5f1d-4c3b-9a7e-1d2f3a4b5c6d';
    expect(
      sourceLinks({
        musicBrainz: { releaseId, releaseGroupId: '1c9d0b3f-6a2e-4d4c-8b8f-2e3a4b5c6d7e' },
      }),
    ).toEqual([
      { key: 'sources.musicbrainz', url: `https://musicbrainz.org/release/${releaseId}` },
    ]);
    expect(
      sourceLinks({
        musicBrainz: { releaseId: null, releaseGroupId: '1c9d0b3f-6a2e-4d4c-8b8f-2e3a4b5c6d7e' },
      }),
    ).toEqual([]);
  });
});
