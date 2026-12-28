import { TestBed } from '@angular/core/testing';
import type { Picture } from '@shelvio/shared/contracts';
import { provideI18n } from '@shelvio/web/shared/i18n';
import { ItemPicture, type PictureSize } from './item-picture';

const cover: Picture = {
  thumbUrl: 'https://img.example.test/cover-thumb.webp',
  largeUrl: 'https://img.example.test/cover-large.webp',
  width: 800,
  height: 1200,
};
const photo: Picture = {
  thumbUrl: 'https://img.example.test/photo-thumb.webp',
  largeUrl: 'https://img.example.test/photo-large.webp',
  width: 1200,
  height: 900,
};

describe('ItemPicture', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideI18n()] }));

  function render(inputs: {
    itemType?: 'book' | 'vinyl';
    cover?: Picture | null;
    photo?: Picture | null;
    sourceUrl?: string | null;
    size?: PictureSize;
  }) {
    const fixture = TestBed.createComponent(ItemPicture);
    fixture.componentRef.setInput('itemType', inputs.itemType ?? 'book');
    fixture.componentRef.setInput('title', 'Solaris');
    for (const name of ['cover', 'photo', 'sourceUrl', 'size'] as const) {
      if (inputs[name] !== undefined) fixture.componentRef.setInput(name, inputs[name]);
    }
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement };
  }

  it.each([
    ['book', 'menu_book'],
    ['vinyl', 'album'],
  ] as const)(
    'shows a %s without pictures as the placeholder of its shape: its icon and its title',
    (itemType, icon) => {
      const { host } = render({ itemType });

      expect(host.classList).toContain(itemType);
      expect(host.querySelector('img')).toBeNull();
      expect(host.querySelector('mat-icon')?.getAttribute('fontIcon')).toBe(icon);
      expect(host.textContent).toContain('Solaris');
    },
  );

  it('shows the cover before the photo, as a thumbnail in the fixed area', async () => {
    const { fixture, host } = render({ cover, photo });

    expect(host.classList).toContain('book');
    expect(host.querySelector('img')?.getAttribute('src')).toBe(cover.thumbUrl);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('img')?.getAttribute('alt')).toBe('Okładka: Solaris');
    });
  });

  it('falls back to the photo without a cover', async () => {
    const { fixture, host } = render({ photo });

    expect(host.querySelector('img')?.getAttribute('src')).toBe(photo.thumbUrl);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('img')?.getAttribute('alt')).toBe('Zdjęcie: Solaris');
    });
  });

  describe('a picture still at its source', () => {
    const sourceUrl = 'https://covers.example.test/1-L.jpg';

    it('takes the placeholder’s place once it has loaded, without telling the source where', async () => {
      const { fixture, host } = render({ sourceUrl });
      const image = host.querySelector('img');
      expect(image?.getAttribute('src')).toBe(sourceUrl);
      expect(image?.getAttribute('referrerpolicy')).toBe('no-referrer');
      expect(image?.hidden).toBe(true);
      expect(host.querySelector('.placeholder')).not.toBeNull();

      image?.dispatchEvent(new Event('load'));
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(image?.getAttribute('alt')).toBe('Okładka: Solaris');
      });

      expect(image?.hidden).toBe(false);
      expect(host.querySelector('.placeholder')).toBeNull();
    });

    it('leaves the placeholder when it can’t be loaded, or is replaced by one still loading', () => {
      const { fixture, host } = render({ sourceUrl });
      host.querySelector('img')?.dispatchEvent(new Event('error'));
      fixture.detectChanges();
      expect(host.querySelector('.placeholder')).not.toBeNull();

      host.querySelector('img')?.dispatchEvent(new Event('load'));
      fixture.componentRef.setInput('sourceUrl', 'https://covers.example.test/2-L.jpg');
      fixture.detectChanges();
      expect(host.querySelector('.placeholder')).not.toBeNull();
    });

    it('gives way to a stored cover', () => {
      const { host } = render({ cover, sourceUrl });

      expect(host.querySelectorAll('img')).toHaveLength(1);
      expect(host.querySelector('img')?.getAttribute('src')).toBe(cover.thumbUrl);
    });
  });

  it('shows the large variant in the picture’s own shape', () => {
    const { host } = render({ photo, size: 'large' });

    const image = host.querySelector('img');
    expect(host.classList).toContain('large');
    expect(image?.getAttribute('src')).toBe(photo.largeUrl);
    expect([image?.getAttribute('width'), image?.getAttribute('height')]).toEqual(['1200', '900']);
  });
});
