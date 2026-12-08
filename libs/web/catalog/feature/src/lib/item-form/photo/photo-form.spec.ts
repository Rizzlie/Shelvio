import type { Picture } from '@shelvio/shared/contracts';
import { photoChange, photoFormOf } from './photo-form';

const saved: Picture = {
  thumbUrl: 'https://images.test/thumb.webp',
  largeUrl: 'https://images.test/large.webp',
  width: 1200,
  height: 900,
};
const uploaded = { imageId: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4ea0', picture: saved };

describe('photoChange', () => {
  it.each([
    ['links a newly uploaded photo', saved, uploaded, { set: { imageId: uploaded.imageId } }],
    ['links a first photo', null, uploaded, { set: { imageId: uploaded.imageId } }],
    ['unlinks a removed photo', saved, null, 'remove'],
    ['keeps an untouched photo', saved, photoFormOf(saved), 'keep'],
    ['keeps no photo as none', null, null, 'keep'],
  ] as const)('%s', (_, before, model, change) => {
    expect(photoChange(before, model)).toEqual(change);
  });
});
