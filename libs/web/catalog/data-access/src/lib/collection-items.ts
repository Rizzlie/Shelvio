import { httpResource } from '@angular/common/http';
import { computed, linkedSignal, type Signal } from '@angular/core';
import { CollectionItemsPage, type ItemSummary } from '@shelvio/shared/contracts';
import { collectionItemsUrl } from './catalog-api';

/** The temporary collection list as a page shows it. */
export interface CollectionItems {
  /** Every item loaded so far, newest first. */
  readonly items: Signal<readonly ItemSummary[]>;
  /** Whether the first page has arrived; until then `items` is empty. */
  readonly loaded: Signal<boolean>;
  /** Whether a page is on its way. */
  readonly loading: Signal<boolean>;
  /** Whether the API has more items after the loaded ones. */
  readonly hasMore: Signal<boolean>;
  /** Asks for the next 50. */
  loadMore(): void;
}

/**
 * The items of the collection whose id is in `collectionId`, 50 at a time, newest first, until
 * `mvp-browse` replaces the list. Each "load more" appends the next page; when `collectionId`
 * changes, the list starts over. Call in an injection context.
 */
export function collectionItems(collectionId: Signal<string>): CollectionItems {
  /** The page to load: the first one, then each page's `nextCursor`. */
  const cursor = linkedSignal<string, string | undefined>({
    source: collectionId,
    computation: () => undefined,
  });
  /** The items of the pages before the one `cursor` names. */
  const earlier = linkedSignal<string, readonly ItemSummary[]>({
    source: collectionId,
    computation: () => [],
  });
  const page = httpResource(
    () => {
      const after = cursor();
      return {
        url: collectionItemsUrl(collectionId()),
        params: after === undefined ? undefined : { cursor: after },
      };
    },
    { parse: CollectionItemsPage.parse },
  );
  /** The page `cursor` names, once it has arrived (while loading, the resource may hold the last one). */
  const current = computed(() => (page.hasValue() && !page.isLoading() ? page.value() : undefined));
  const items = computed(() => [...earlier(), ...(current()?.items ?? [])]);

  return {
    items,
    loaded: computed(() => current() !== undefined || cursor() !== undefined),
    loading: page.isLoading,
    hasMore: computed(() => !!current()?.nextCursor),
    loadMore: () => {
      const next = current()?.nextCursor;
      if (!next) return;
      earlier.set(items());
      cursor.set(next);
    },
  };
}
