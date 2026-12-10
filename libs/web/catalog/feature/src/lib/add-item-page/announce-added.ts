import { inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { Item } from '@shelvio/shared/contracts';
import { itemLink } from '@shelvio/web/catalog/data-access';

const ADDED = marker('add.added', undefined, 'catalog');
const VIEW = marker('add.view', undefined, 'catalog');

/**
 * Returns what "Dodaj pozycję" says once an item is saved, by hand or from Szukaj: "Dodano do
 * kolekcji …" with "Zobacz", which opens the new item. Call in an injection context.
 */
export function injectAnnounceAdded(): (item: Item) => void {
  const snackBar = inject(MatSnackBar);
  const router = inject(Router);
  const transloco = inject(TranslocoService);
  return (item) => {
    const message = transloco.translate(`catalog.${ADDED}`, { name: item.collection.name });
    snackBar
      .open(message, transloco.translate(`catalog.${VIEW}`), { duration: 6000 })
      .onAction()
      .subscribe(() => router.navigate(itemLink(item.id)));
  };
}
