import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PHOTO_LIMITS, type UploadedPhoto } from '@shelvio/shared/contracts';
import { downscaledSize, PhotoUploadStore } from './photo-upload-store';

describe('downscaledSize', () => {
  it.each([
    [4000, 3000, { width: 2400, height: 1800 }],
    [3000, 4000, { width: 1800, height: 2400 }],
    [4800, 4800, { width: 2400, height: 2400 }],
  ])('shrinks %i×%i to fit 2400 px on the longer side', (width, height, expected) => {
    expect(downscaledSize(width, height)).toEqual(expected);
  });

  it.each([
    [2400, 1600],
    [800, 600],
  ])('leaves %i×%i as it is', (width, height) => {
    expect(downscaledSize(width, height)).toBeUndefined();
  });
});

describe('PhotoUploadStore', () => {
  let api: HttpTestingController;
  let uploader: InstanceType<typeof PhotoUploadStore>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), PhotoUploadStore],
    });
    api = TestBed.inject(HttpTestingController);
    uploader = TestBed.inject(PhotoUploadStore);
  });

  afterEach(() => api.verify());

  const uploaded: UploadedPhoto = {
    imageId: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e90',
    thumbUrl: 'https://img.example.test/thumb.webp',
    largeUrl: 'https://img.example.test/large.webp',
    width: 1200,
    height: 800,
  };

  it('uploads the photo in the multipart field `file` and answers the stored photo', async () => {
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'okladka.jpg', {
      type: 'image/jpeg',
    });

    const uploading = uploader.upload(file);
    const request = await vi.waitFor(() =>
      api.expectOne({ method: 'POST', url: '/api/images/photos' }),
    );
    const body = request.request.body as FormData;
    expect((body.get('file') as File).name).toBe('okladka.jpg');
    request.flush(uploaded);

    expect(await uploading).toEqual(uploaded);
  });

  it('refuses a file over 10 MB as the API would, without sending it', async () => {
    const result = await uploader.upload(
      new Blob([new Uint8Array(PHOTO_LIMITS.maxBytes + 1)], { type: 'image/jpeg' }),
    );

    expect(result).toEqual({
      refused: 'image.tooLarge',
      params: { maxBytes: PHOTO_LIMITS.maxBytes },
    });
    api.expectNone({ method: 'POST' });
  });

  it('answers a file the API refuses as refused, with the problem’s params', async () => {
    const uploading = uploader.upload(new Blob(['gif'], { type: 'image/gif' }));
    await vi.waitFor(() =>
      api.expectOne({ method: 'POST', url: '/api/images/photos' }).flush(
        {
          type: 'about:blank',
          title: 'Bad Request',
          status: 400,
          code: 'image.unsupportedType',
          params: {},
        },
        { status: 400, statusText: 'Bad Request' },
      ),
    );

    expect(await uploading).toEqual({ refused: 'image.unsupportedType', params: {} });
  });

  it('throws any other failure', async () => {
    const uploading = uploader.upload(new Blob(['jpeg'], { type: 'image/jpeg' }));
    const failed = uploading.catch((failure: unknown) => failure);
    await vi.waitFor(() =>
      api
        .expectOne({ method: 'POST', url: '/api/images/photos' })
        .flush(null, { status: 500, statusText: 'Server Error' }),
    );

    expect(await failed).toMatchObject({ status: 500 });
  });
});
