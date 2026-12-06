import { HttpClient } from '@angular/common/http';
import { computed, inject, linkedSignal } from '@angular/core';
import { signalStore, withComputed, withMethods } from '@ngrx/signals';
import { Collection, CollectionList } from '@shelvio/shared/contracts';
import { withHttpResource } from '@shelvio/web/shared/server-data';
import { firstValueFrom, map } from 'rxjs';
import { COLLECTIONS_URL, collectionUrl } from './collections-api';
import { canEditItems } from './item-permissions';

/** One collection read from the list by id: not loaded yet, on the list, or not on it. */
export type CollectionById =
  | { readonly state: 'loading' }
  | { readonly state: 'found'; readonly collection: Collection }
  | { readonly state: 'missing' };

const LOADING: CollectionById = { state: 'loading' };
const MISSING: CollectionById = { state: 'missing' };

/** `list` with `collection` in place of the one with its id, or added at the end. */
const upsert = (list: CollectionList, collection: Collection): CollectionList =>
  list.some(({ id }) => id === collection.id)
    ? list.map((entry) => (entry.id === collection.id ? collection : entry))
    : [...list, collection];

/**
 * The signed-in person's collections (ADR 0006), the one source of a collection: the sidebar lists
 * `collections()` in the API's Polish alphabetical order, empty until the first answer, and a
 * collection's pages read theirs with `byId`. A create or a rename writes the API's answer into
 * the list, so a new collection is found at once, and every change then asks for the list again,
 * so the order and names are always the API's.
 */
export const CollectionsStore = signalStore(
  { providedIn: 'root' },
  withHttpResource('list', () => COLLECTIONS_URL, { parse: CollectionList.parse }),
  withComputed(({ list }) => {
    /**
     * The list as last read: a failed reload keeps it, so a collection whose page is open (and so
     * reads it) stays found instead of going back to loading.
     */
    const _known = linkedSignal<CollectionList | undefined, CollectionList | undefined>({
      source: list,
      computation: (answer, previous) => answer ?? previous?.value,
    });
    const collections = computed(() => _known() ?? []);
    return {
      _known,
      collections,
      /** Whether the API has answered, so an empty `collections()` really means none. */
      loaded: computed(() => _known() !== undefined),
      /** The collections new items may go to ("Do kolekcji"), in the same order. */
      addTargets: computed(() => collections().filter(({ role }) => canEditItems(role))),
    };
  }),
  withMethods(({ _known, setList, reloadList }, http = inject(HttpClient)) => {
    const asCollection = map((body: unknown) => Collection.parse(body));

    /** Writes the API's answer into the list (once there is one), then asks for it again. */
    const writeBack = async (request: Promise<Collection>): Promise<Collection> => {
      const collection = await request;
      const current = _known();
      if (current) setList(upsert(current, collection));
      reloadList();
      return collection;
    };

    /** The collection with `id` on the list, `undefined` until it has loaded or when it isn't on it. */
    const find = (id: string): Collection | undefined =>
      _known()?.find((candidate) => candidate.id === id);

    return {
      /** Where the collection with `id` stands: loading, found on the list, or missing from it. */
      byId(id: string): CollectionById {
        if (!_known()) return LOADING;
        const found = find(id);
        return found ? { state: 'found', collection: found } : MISSING;
      },
      /**
       * The collection with `id` as the list now has it (after a rename, say), for a page shown
       * only once `byId` has found it; anywhere else it throws. Reads the list, so a `computed`
       * using it follows changes.
       */
      collection(id: string): Collection {
        const found = find(id);
        if (!found) throw new Error(`Collection ${id} is not on the list: read it only once found`);
        return found;
      },
      /** Creates a collection with the signed-in person as its Owner. */
      create(name: string): Promise<Collection> {
        return writeBack(firstValueFrom(http.post(COLLECTIONS_URL, { name }).pipe(asCollection)));
      },
      /** Renames a collection (Owner only). */
      rename(id: string, name: string): Promise<Collection> {
        return writeBack(
          firstValueFrom(http.patch(collectionUrl(id), { name }).pipe(asCollection)),
        );
      },
      /** Deletes a collection (Owner only); it disappears for everyone with access. */
      async remove(id: string): Promise<void> {
        await firstValueFrom(http.delete<void>(collectionUrl(id)));
        reloadList();
      },
    };
  }),
);
