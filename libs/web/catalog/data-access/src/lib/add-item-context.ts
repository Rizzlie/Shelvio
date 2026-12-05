import { computed, inject, type Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { type ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import type { Collection, Item } from '@shelvio/shared/contracts';
import { filter } from 'rxjs';
import type { AddItemContext } from './catalog-paths';

/** The innermost route, whose resolved data includes everything resolved above it. */
const deepest = (route: ActivatedRouteSnapshot): ActivatedRouteSnapshot =>
  route.firstChild ? deepest(route.firstChild) : route;

/** The collection a page is about, from what its route resolved: a collection or an item. */
function collectionOf(route: ActivatedRouteSnapshot): string | undefined {
  const { collection, item } = route.data as { collection?: Collection; item?: Item };
  return collection?.id ?? item?.collection.id;
}

/**
 * Where "Dodaj" would start from on the current page: the collection the page shows, or the
 * collection of the item it shows. Follows navigation. Call in an injection context.
 */
export function injectAddItemContext(): Signal<AddItemContext> {
  const router = inject(Router);
  const navigated = toSignal(router.events.pipe(filter((e) => e instanceof NavigationEnd)));
  return computed(() => {
    navigated();
    const collection = collectionOf(deepest(router.routerState.snapshot.root));
    return collection ? { collection } : {};
  });
}
