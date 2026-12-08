import { Component, computed, inject } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { editItemLink, ItemStore } from '@shelvio/web/catalog/data-access';
import {
  canEditItems,
  collectionLink,
  CollectionsStore,
} from '@shelvio/web/collections/data-access';
import { DisplayDatePipe, MoneyPipe } from '@shelvio/web/shared/formatting';
import { injectConfirm, ItemPicture, RatingStars } from '@shelvio/web/shared/ui';
import {
  CONSUMED_KEYS,
  CREDIT_ROLE_KEYS,
  OWNERSHIP_STATUS_KEYS,
  PRIORITY_KEYS,
  ROLE_KEYS,
} from '../labels';
import { injectOpenedItem } from '../item-frame/item-frame';
import { injectMarkOwned } from '../mark-owned-dialog/mark-owned-dialog';
import { injectMoveItem } from '../move-item-dialog/move-item-dialog';
import { editionRows } from './edition-rows';
import { sourceLinks } from './source-links';

/** "Usunąć „<tytuł>”? Tej operacji nie można cofnąć." with "Anuluj" / "Usuń" (UI brief 3.7). */
const DELETE = {
  title: marker('item.deleteDialog.title', undefined, 'catalog'),
  message: marker('item.deleteDialog.message', undefined, 'catalog'),
  confirm: marker('item.actions.delete', undefined, 'catalog'),
} as const;

/** The snackbar once "Mam to!" is saved (UI brief 3.2). */
const MARKED_OWNED = marker('item.markedOwned', undefined, 'catalog');

/** The snackbar once "Przenieś" is done (UI brief 3.7). */
const MOVED = marker('item.moved', undefined, 'catalog');

/**
 * An item's own page (UI brief 3.3): the breadcrumb (one back arrow on a phone), the pictures (cover,
 * then photo) and the purchase card on the left, and on the right the status, title, rating, the creators
 * ("Name · rola" in the printed order), edition details, organisation (the collection, the shelf,
 * the genre chips and the tag chips) and notes. Empty fields are hidden; who added the item is never shown. Those who
 * may edit the collection's items get Edytuj, Przenieś and Usuń beside the breadcrumb, or in the
 * "⋮" menu on a phone, and for a wanted item "Mam to", which records the purchase in the "Mam to!"
 * dialog. Przenieś, offered only when there is another collection to move to, picks it in its dialog and the page then shows the item there;
 * Usuń asks first and then goes back to the collection. A quiet "Źródła" line at the bottom links
 * the metadata sources the item came from.
 */
@Component({
  imports: [
    DisplayDatePipe,
    ItemPicture,
    MatButton,
    MatIcon,
    MatIconButton,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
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
  /** From the route's `ItemStore`, once `ItemFrame` has loaded it. */
  protected readonly item = injectOpenedItem();

  private readonly store = inject(ItemStore);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly confirm = injectConfirm();
  private readonly askMarkOwned = injectMarkOwned();
  private readonly askMove = injectMoveItem();
  private readonly snackBar = inject(MatSnackBar);
  private readonly collections = inject(CollectionsStore);

  protected readonly canEdit = computed(() => canEditItems(this.item().collection.role));
  protected readonly editLink = computed(() => editItemLink(this.item().id));
  /** "Mam to": for a wanted item, when the person may edit the collection's items. */
  /** Where "Przenieś" may take the item: the add targets, in the sidebar's order, but its own. */
  private readonly moveTargets = computed(() =>
    this.collections.addTargets().filter(({ id }) => id !== this.item().collection.id),
  );
  /** "Przenieś": when the person may edit the collection's items and has another to move to. */
  protected readonly canMove = computed(() => this.canEdit() && this.moveTargets().length > 0);
  protected readonly canMarkOwned = computed(
    () => this.canEdit() && this.item().ownershipStatus === 'wanted',
  );

  protected readonly collectionLink = computed(() => collectionLink(this.item().collection.id));
  protected readonly statusKey = computed(() => OWNERSHIP_STATUS_KEYS[this.item().ownershipStatus]);
  protected readonly priorityKey = computed(() => {
    const { ownershipStatus, priority } = this.item();
    return ownershipStatus === 'wanted' && priority ? PRIORITY_KEYS[priority] : undefined;
  });
  protected readonly consumedKey = computed(() => CONSUMED_KEYS[this.item().itemType]);
  protected readonly creditRoleKeys = CREDIT_ROLE_KEYS;
  protected readonly roleKey = computed(() => ROLE_KEYS[this.item().collection.role]);
  protected readonly subtitle = computed(() => {
    const item = this.item();
    return item.itemType === 'book' ? item.book.subtitle : null;
  });
  protected readonly edition = computed(() => editionRows(this.item()));
  /** The "Źródła" line: none for an item entered by hand. */
  protected readonly sources = computed(() => sourceLinks(this.item().externalIds));

  /**
   * The pictures on the left, each `large`: the cover, then the person's photo, or the type's
   * placeholder when the item has neither. Each `ItemPicture` gets one of the two, so it shows
   * that one with its own alt text.
   */
  protected readonly pictures = computed(() => {
    const { cover, photo } = this.item();
    if (!cover && !photo) return [{ cover: null, photo: null }];
    return [...(cover ? [{ cover, photo: null }] : []), ...(photo ? [{ cover: null, photo }] : [])];
  });

  /** The purchase card: for an owned item, when the person may see it and something is filled. */
  protected readonly purchase = computed(() => {
    const { ownershipStatus, purchase } = this.item();
    return ownershipStatus === 'owned' && (purchase?.price || purchase?.date) ? purchase : null;
  });

  /**
   * "Mam to!": once saved, the store holds the owned item, so the page shows Mam and the purchase
   * card, and the snackbar confirms it.
   */
  protected async markOwned(): Promise<void> {
    const owned = await this.askMarkOwned({
      item: this.item(),
      save: (request) => this.store.markOwned(request),
    });
    if (owned) this.notify(MARKED_OWNED);
  }

  /**
   * "Przenieś": once moved, the store holds the item in its new collection, so the page shows it
   * there (without a shelf, with the matched tags), and the snackbar names the collection.
   */
  protected async move(): Promise<void> {
    const moved = await this.askMove({
      item: this.item(),
      targets: this.moveTargets(),
      save: (request) => this.store.move(request),
    });
    if (moved) this.notify(MOVED, { collection: moved.collection.name });
  }

  /** A short confirmation in the snackbar, without "Cofnij" (UI brief rule). */
  private notify(key: string, params?: Record<string, unknown>): void {
    this.snackBar.open(this.transloco.translate(`catalog.${key}`, params), undefined, {
      duration: 4000,
    });
  }

  /** Deletes the item once confirmed, then shows its collection, where it is gone. */
  protected async delete(): Promise<void> {
    const { title, collection } = this.item();
    const t = (key: string, params?: Record<string, unknown>) =>
      this.transloco.translate(`catalog.${key}`, params);
    const confirmed = await this.confirm({
      title: t(DELETE.title, { title }),
      message: t(DELETE.message),
      cancel: this.transloco.translate('shared.actions.cancel'),
      confirm: t(DELETE.confirm),
      destructive: true,
    });
    if (!confirmed) return;
    await this.store.remove();
    await this.router.navigate(collectionLink(collection.id));
  }
}
