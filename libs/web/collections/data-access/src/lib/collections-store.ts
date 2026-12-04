import { HttpClient, httpResource } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import { signalStore, withComputed, withMethods, withProps } from '@ngrx/signals';
import { Collection, CollectionList, type CollectionRole } from '@shelvio/shared/contracts';
import { firstValueFrom, map } from 'rxjs';
import { COLLECTIONS_URL, collectionUrl } from './collections-api';

/**
 * The roles that may add items to a collection (`item:edit` on the API). `mvp-sharing` adds the
 * Contributor (yes) and the Viewer (no).
 */
const ADDS_ITEMS = { owner: true } as const satisfies Record<CollectionRole, boolean>;

/**
 * The signed-in person's collections, as the sidebar lists them: `collections()` in the API's
 * Polish alphabetical order, empty until the first answer. Every change goes to the API, then the
 * list is asked for again, so the order and names are always the API's.
 */
export const CollectionsStore = signalStore(
  { providedIn: 'root' },
  withProps(() => ({
    _list: httpResource(() => COLLECTIONS_URL, { parse: CollectionList.parse }),
  })),
  withComputed(({ _list }) => {
    const collections = computed(() => (_list.hasValue() ? _list.value() : []));
    return {
      collections,
      /** Whether the API has answered, so an empty `collections()` really means none. */
      loaded: computed(() => _list.hasValue()),
      /** The collections new items may go to ("Do kolekcji"), in the same order. */
      addTargets: computed(() => collections().filter(({ role }) => ADDS_ITEMS[role])),
    };
  }),
  withMethods(({ _list }, http = inject(HttpClient)) => {
    /** Sends a change, refreshes the list, and hands back the API's answer. */
    const change = async <T>(request: Promise<T>): Promise<T> => {
      const answer = await request;
      _list.reload();
      return answer;
    };
    const asCollection = map((body: unknown) => Collection.parse(body));
    return {
      /**
       * `collection` as the list now has it (after a rename, say), or as given while the list is
       * loading. Reads the list, so a `computed` using it follows changes.
       */
      latest(collection: Collection): Collection {
        return _list.hasValue()
          ? (_list.value().find(({ id }) => id === collection.id) ?? collection)
          : collection;
      },
      /** Creates a collection with the signed-in person as its Owner. */
      create(name: string): Promise<Collection> {
        return change(firstValueFrom(http.post(COLLECTIONS_URL, { name }).pipe(asCollection)));
      },
      /** Renames a collection (Owner only). */
      rename(id: string, name: string): Promise<Collection> {
        return change(firstValueFrom(http.patch(collectionUrl(id), { name }).pipe(asCollection)));
      },
      /** Deletes a collection (Owner only); it disappears for everyone with access. */
      remove(id: string): Promise<void> {
        return change(firstValueFrom(http.delete<void>(collectionUrl(id))));
      },
    };
  }),
);
