import { editionIds } from './edition-ids';

const release = '3b7a2c1e-5d4f-4e8a-9c6b-1f2e3d4c5b6a';

describe('editionIds', () => {
  it('names a book by its ISBN-13, not by its library records', () => {
    expect(editionIds('9788308049181', { bn: { recordId: 'b0000006108474' } })).toEqual({
      isbn13: '9788308049181',
    });
  });

  it('names a record by its releases, not by the master or the release group', () => {
    expect(
      editionIds(null, {
        discogs: { releaseId: 1563251, masterId: 77 },
        musicBrainz: { releaseId: release, releaseGroupId: release.replace('3b', '4c') },
      }),
    ).toEqual({ discogsReleaseId: 1563251, musicbrainzReleaseId: release });
  });

  it('is undefined when nothing identifies the edition', () => {
    expect(editionIds(null, {})).toBeUndefined();
    expect(
      editionIds(null, {
        bn: { recordId: 'b0000006108474' },
        discogs: { releaseId: null, masterId: 77 },
      }),
    ).toBeUndefined();
  });
});
