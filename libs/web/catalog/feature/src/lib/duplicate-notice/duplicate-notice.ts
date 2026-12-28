import { Component, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import type { DuplicatesQuery } from '@shelvio/shared/contracts';
import { DuplicatesStore, itemLink } from '@shelvio/web/catalog/data-access';
import { DUPLICATE_KEYS } from '../labels';

/**
 * The soft amber notice (UI brief 3.4) that the person already has the edition, "Masz już tę
 * pozycję w kolekcji …", or else wants it, "Ta pozycja jest na liście życzeń w kolekcji …", with
 * "Zobacz" to that item. Takes no room without a duplicate, and never blocks saving. Its host is
 * `display: contents`, so the notice is an item of its parent's layout.
 */
@Component({
  imports: [MatIcon, RouterLink, TranslocoDirective],
  providers: [DuplicatesStore],
  selector: 'app-duplicate-notice',
  templateUrl: './duplicate-notice.html',
  styleUrl: './duplicate-notice.scss',
})
export class DuplicateNotice {
  /** What identifies the edition; `undefined` when nothing does, and then nothing is checked. */
  readonly edition = input.required<DuplicatesQuery | undefined>();

  private readonly duplicates = inject(DuplicatesStore);
  protected readonly duplicate = this.duplicates.duplicate;

  protected readonly keys = DUPLICATE_KEYS;
  protected readonly itemLink = itemLink;

  constructor() {
    this.duplicates.forEdition(this.edition);
  }
}
