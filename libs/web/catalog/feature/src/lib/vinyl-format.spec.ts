import type { VinylDetails } from '@shelvio/shared/contracts';
import { vinylFormatParts } from './vinyl-format';

const none: VinylDetails = {
  label: null,
  catalogueNumber: null,
  country: null,
  year: null,
  originalYear: null,
  discCount: null,
  size: null,
  speed: null,
  releaseKind: null,
  reissue: false,
  formatNotes: null,
  barcode: null,
};

describe('vinylFormatParts', () => {
  it('is empty for a record with no format details', () => {
    expect(vinylFormatParts(none)).toEqual([]);
  });

  it('gives the size alone, or the disc count in words when the size is unknown', () => {
    expect(vinylFormatParts({ ...none, size: '7' })).toEqual([{ text: '7″' }]);
    expect(vinylFormatParts({ ...none, discCount: 3 })).toEqual([
      { key: 'values.discCount', params: { count: 3 } },
    ]);
  });
});
