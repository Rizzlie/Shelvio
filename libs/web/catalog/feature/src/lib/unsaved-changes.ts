import { inject, type Signal } from '@angular/core';
import type { CanDeactivateFn } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { injectConfirm } from '@shelvio/web/shared/ui';

/** A page whose form may hold changes that would be lost by leaving it. */
export interface HasUnsavedChanges {
  readonly unsavedChanges: Signal<boolean>;
}

/** "Odrzucić zmiany?" with "Zostań" and "Odrzuć" (UI brief 3.5). */
const DISCARD = {
  title: marker('form.discard.title', undefined, 'catalog'),
  cancel: marker('form.discard.stay', undefined, 'catalog'),
  confirm: marker('form.discard.confirm', undefined, 'catalog'),
} as const;

/**
 * Lets the person leave a page with unsaved changes only after "Odrzucić zmiany?" → "Odrzuć";
 * "Zostań" keeps them on it. A page without changes is left straight away, and so is a route
 * whose page never showed (its item still loading, or missing).
 */
export const confirmDiscard: CanDeactivateFn<HasUnsavedChanges | null> = (page) => {
  if (!page?.unsavedChanges()) return true;
  const transloco = inject(TranslocoService);
  const t = (key: string) => transloco.translate(`catalog.${key}`);
  return injectConfirm()({
    title: t(DISCARD.title),
    cancel: t(DISCARD.cancel),
    confirm: t(DISCARD.confirm),
    destructive: true,
  });
};
