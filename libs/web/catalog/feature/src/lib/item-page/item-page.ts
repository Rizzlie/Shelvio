import { Component, computed, input } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import type { Item } from '@shelvio/shared/contracts';
import { collectionLink } from '@shelvio/web/collections/data-access';
import { DisplayDatePipe, MoneyPipe } from '@shelvio/web/shared/formatting';
import { ItemPicture, RatingStars } from '@shelvio/web/shared/ui';
import { CONSUMED_KEYS, OWNERSHIP_STATUS_KEYS, PRIORITY_KEYS, ROLE_KEYS } from '../labels';
import { editionRows } from './edition-rows';

/**
 * An item's own page (UI brief 3.3): the breadcrumb (one back arrow on a phone), the picture and
 * the purchase card on the left, and on the right the status, title, rating, edition details,
 * organisation and notes. Empty fields are hidden; who added the item is never shown. Edytuj,
 * Przenieś, Usuń and "Mam to" join with tickets 03, 07 and 08; creators, genres, shelf, tags and
 * the "Źródła" line with theirs.
 */
@Component({
  imports: [
    DisplayDatePipe,
    ItemPicture,
    MatIcon,
    MatIconButton,
    MoneyPipe,
    RatingStars,
    RouterLink,
    TranslocoDirective,
  ],
  selector: 'app-item-page',
  templateUrl: './item-page.html',
  styleUrl: './item-page.scss',
})
export class ItemPage {
  /** From the route's resolver; an inaccessible item never gets here (404 instead). */
  readonly item = input.required<Item>();

  protected readonly collectionLink = computed(() => collectionLink(this.item().collection.id));
  protected readonly statusKey = computed(() => OWNERSHIP_STATUS_KEYS[this.item().ownershipStatus]);
  protected readonly priorityKey = computed(() => {
    const { ownershipStatus, priority } = this.item();
    return ownershipStatus === 'wanted' && priority ? PRIORITY_KEYS[priority] : undefined;
  });
  protected readonly consumedKey = computed(() => CONSUMED_KEYS[this.item().itemType]);
  protected readonly roleKey = computed(() => ROLE_KEYS[this.item().collection.role]);
  protected readonly subtitle = computed(() => {
    const item = this.item();
    return item.itemType === 'book' ? item.book.subtitle : null;
  });
  protected readonly edition = computed(() => editionRows(this.item()));

  /** The purchase card: for an owned item, when the person may see it and something is filled. */
  protected readonly purchase = computed(() => {
    const { ownershipStatus, purchase } = this.item();
    return ownershipStatus === 'owned' && (purchase?.price || purchase?.date) ? purchase : null;
  });
}
