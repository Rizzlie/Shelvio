import { TestBed } from '@angular/core/testing';
import { provideI18n } from '@shelvio/web/shared/i18n';
import { RatingStars } from './rating-stars';

describe('RatingStars', () => {
  it('fills the stars up to the rating, and says the rating to screen readers', async () => {
    TestBed.configureTestingModule({ providers: [provideI18n()] });
    const fixture = TestBed.createComponent(RatingStars);
    fixture.componentRef.setInput('rating', 3);
    const host = fixture.nativeElement as HTMLElement;

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[aria-label="Ocena: 3 z 5"]')).not.toBeNull();
    });
    const stars = [...host.querySelectorAll('mat-icon')].map((star) =>
      star.getAttribute('fontIcon'),
    );
    expect(stars).toEqual(['star', 'star', 'star', 'star_outline', 'star_outline']);
  });
});
