import {
  computed,
  DestroyRef,
  inject,
  Injectable,
  type Signal,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { type ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import type { AddItemContext } from './catalog-paths';

/** The `collectionId` of the innermost route that has one: the collection a page shows. */
const collectionIdOf = (route: ActivatedRouteSnapshot): string | undefined =>
  (route.firstChild && collectionIdOf(route.firstChild)) ??
  route.paramMap.get('collectionId') ??
  undefined;

/** The collection of the item on screen, which its page shows with `showItemCollection`. */
@Injectable({ providedIn: 'root' })
class ItemCollection {
  private readonly shown = signal<Signal<string | undefined> | undefined>(undefined);

  readonly id = computed(() => this.shown()?.());

  show(collectionId: Signal<string | undefined>, destroyRef: DestroyRef): void {
    this.shown.set(collectionId);
    destroyRef.onDestroy(() => {
      if (untracked(this.shown) === collectionId) this.shown.set(undefined);
    });
  }
}

/**
 * Tells "Dodaj" the collection of the item on screen, for as long as the calling view lives (the
 * item's route frame). Call in an injection context.
 */
export function showItemCollection(collectionId: Signal<string | undefined>): void {
  inject(ItemCollection).show(collectionId, inject(DestroyRef));
}

/**
 * Where "Dodaj" would start from on the current page: the collection the page shows (its route's
 * `collectionId`), or the collection of the item it shows. Follows navigation. Call in an
 * injection context.
 */
export function injectAddItemContext(): Signal<AddItemContext> {
  const router = inject(Router);
  const itemCollection = inject(ItemCollection).id;
  const navigated = toSignal(router.events.pipe(filter((e) => e instanceof NavigationEnd)));
  return computed(() => {
    navigated();
    const collection = collectionIdOf(router.routerState.snapshot.root) ?? itemCollection();
    return collection ? { collection } : {};
  });
}
