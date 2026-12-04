import { Component, computed, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';

/** Stars in a rating: whole stars only. */
const STARS = [1, 2, 3, 4, 5] as const;

/**
 * A 1–5 rating as five stars filled up to the value, with no number beside them (theme
 * decisions, "Rating"); screen readers hear "Ocena: 4 z 5".
 */
@Component({
  imports: [MatIcon, TranslocoPipe],
  selector: 'app-rating-stars',
  templateUrl: './rating-stars.html',
  styleUrl: './rating-stars.scss',
})
export class RatingStars {
  readonly rating = input.required<number>();

  protected readonly stars = computed(() =>
    STARS.map((star) => (star <= this.rating() ? 'star' : 'star_outline')),
  );
}
