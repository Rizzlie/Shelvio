import { computed } from '@angular/core';
import {
  patchState,
  signalMethod,
  signalStore,
  withComputed,
  withMethods,
  withState,
} from '@ngrx/signals';
import { CollectionItemsPage, type ItemSummary } from '@shelvio/shared/contracts';
import { withHttpResource } from '@shelvio/web/shared/server-data';
import { collectionItemsUrl } from './catalog-api';

/** Where the list stands: from its first page, then from each "load more". */
interface ListState {
  /** The page to load: the first one, then each page's `nextCursor`. */
  readonly cursor: string | undefined;
  /** The items of the pages before the one `cursor` names. */
  readonly earlier: readonly ItemSummary[];
}

const FIRST_PAGE: ListState = { cursor: undefined, earlier: [] };

/**
 * The items of one collection for its page (ADR 0006), 50 at a time, newest first, until
 * `mvp-browse` replaces the list: provide it in the page's component and connect the collection
 * with `forCollection`. Each `loadMore()` appends the next page; another collection starts the list
 * over. Nothing is asked before `forCollection` names a collection.
 */
export const CollectionItemsStore = signalStore(
  withState<ListState & { readonly collectionId: string | undefined }>({
    collectionId: undefined,
    ...FIRST_PAGE,
  }),
  withHttpResource(
    'page',
    ({ collectionId, cursor }) => {
      const id = collectionId();
      if (!id) return undefined;
      const after = cursor();
      return {
        url: collectionItemsUrl(id),
        params: after === undefined ? undefined : { cursor: after },
      };
    },
    { parse: CollectionItemsPage.parse },
  ),
  withComputed(({ cursor, earlier, page, pageLoading }) => {
    /** The page `cursor` names, once it has arrived (while loading, the resource may hold the last one). */
    const current = computed(() => (pageLoading() ? undefined : page()));
    return {
      /** Every item loaded so far, newest first. */
      items: computed((): readonly ItemSummary[] => [...earlier(), ...(current()?.items ?? [])]),
      /** Whether the first page has arrived; until then `items` is empty. */
      loaded: computed(() => current() !== undefined || cursor() !== undefined),
      /** Whether a page is on its way. */
      loading: pageLoading,
      /** Whether the API has more items after the loaded ones. */
      hasMore: computed(() => !!current()?.nextCursor),
    };
  }),
  withMethods((store) => ({
    /** The collection to list; another one starts the list over from its first page. */
    forCollection: signalMethod((collectionId: string) => {
      if (collectionId !== store.collectionId()) {
        patchState(store, { collectionId, ...FIRST_PAGE });
      }
    }),
    /** Asks for the next 50, if there are more. */
    loadMore(): void {
      const next = store.page()?.nextCursor;
      if (!next || store.pageLoading()) return;
      patchState(store, { earlier: store.items(), cursor: next });
    },
  })),
);
