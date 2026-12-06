import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { patchState, signalMethod, signalStore, withMethods, withState } from '@ngrx/signals';
import { type ErrorCode, OrganisationList, Shelf } from '@shelvio/shared/contracts';
import { withHttpResource } from '@shelvio/web/shared/server-data';
import { problemOf } from '@shelvio/web/shared/i18n';
import { firstValueFrom, map, type Observable } from 'rxjs';

/** A collection's shelves or its tags: the two lists of "Półki i tagi", managed the same way. */
export type OrganisationKind = 'shelves' | 'tags';

/** A shelf or a tag as the API answers a create or a rename: `{ id, name }`. */
export type OrganisationEntryRef = Shelf;

/** A create or a rename the API refused because the collection already has the name. */
export interface NameTaken {
  readonly refused: 'nameTaken';
}

/** What a create or a rename comes back with: the API's answer, or a taken name. */
export type OrganisationSaveResult = OrganisationEntryRef | NameTaken;

/** Where each kind lives on the API, and the problem code of a name it already has. */
const KINDS = {
  shelves: {
    list: (collectionId: string) => `/api/collections/${encodeURIComponent(collectionId)}/shelves`,
    one: (id: string) => `/api/shelves/${encodeURIComponent(id)}`,
    nameTaken: 'shelf.nameTaken',
  },
  tags: {
    list: (collectionId: string) => `/api/collections/${encodeURIComponent(collectionId)}/tags`,
    one: (id: string) => `/api/tags/${encodeURIComponent(id)}`,
    nameTaken: 'tag.nameTaken',
  },
} as const satisfies Record<
  OrganisationKind,
  { list: (collectionId: string) => string; one: (id: string) => string; nameTaken: ErrorCode }
>;

const NAME_TAKEN: NameTaken = { refused: 'nameTaken' };

/**
 * One collection's shelves and tags for one view (ADR 0006): provide it in the view's component,
 * connect the collection with `forCollection`, and read `shelves()` and `tags()`, each in the
 * API's Polish alphabetical order with its item count, `undefined` until the API has answered.
 * Nothing is asked while the collection is `undefined`, and the tags not before `loadTags()`.
 * After every change the changed list is asked for again, so order and counts are the API's.
 */
export const OrganisationStore = signalStore(
  withState({ collectionId: undefined as string | undefined, tagsWanted: false }),
  withHttpResource(
    'shelves',
    ({ collectionId }) => {
      const id = collectionId();
      return id ? KINDS.shelves.list(id) : undefined;
    },
    { parse: OrganisationList.parse },
  ),
  withHttpResource(
    'tags',
    ({ collectionId, tagsWanted }) => {
      const id = collectionId();
      return id && tagsWanted() ? KINDS.tags.list(id) : undefined;
    },
    { parse: OrganisationList.parse },
  ),
  withMethods((store, http = inject(HttpClient)) => {
    const reload = {
      shelves: store.reloadShelves,
      tags: store.reloadTags,
    } satisfies Record<OrganisationKind, () => void>;

    /** Sends a change and asks for the list again once the API has made it. */
    const change = async <T>(kind: OrganisationKind, request: Promise<T>): Promise<T> => {
      const answer = await request;
      reload[kind]();
      return answer;
    };

    /** A create or a rename: the API's `{ id, name }`, or `NAME_TAKEN` for a taken name. */
    const save = async (
      kind: OrganisationKind,
      request: Observable<unknown>,
    ): Promise<OrganisationSaveResult> => {
      try {
        return await change(kind, firstValueFrom(request.pipe(map((body) => Shelf.parse(body)))));
      } catch (error) {
        if (problemOf(error)?.code === KINDS[kind].nameTaken) return NAME_TAKEN;
        throw error;
      }
    };

    return {
      /** The collection whose shelves and tags to hold; nothing is asked while `undefined`. */
      forCollection: signalMethod((collectionId: string | undefined) =>
        patchState(store, { collectionId }),
      ),
      /** Asks for the tags too, from now on (the item form's "Tagi" waits for its first focus). */
      loadTags(): void {
        patchState(store, { tagsWanted: true });
      },
      /** Adds a shelf or a tag to the collection. */
      create(kind: OrganisationKind, name: string): Promise<OrganisationSaveResult> {
        const collectionId = store.collectionId();
        if (!collectionId) return Promise.reject(new Error(`No collection to add ${kind} to`));
        return save(kind, http.post(KINDS[kind].list(collectionId), { name }));
      },
      /** Renames a shelf or a tag. */
      rename(kind: OrganisationKind, id: string, name: string): Promise<OrganisationSaveResult> {
        return save(kind, http.patch(KINDS[kind].one(id), { name }));
      },
      /** Deletes one: a shelf's items stay without a shelf, a tag leaves its items. */
      remove(kind: OrganisationKind, id: string): Promise<void> {
        return change(kind, firstValueFrom(http.delete<void>(KINDS[kind].one(id))));
      },
    };
  }),
);

/** Whether a create or a rename was refused for a taken name. */
export const isNameTaken = (result: OrganisationSaveResult): result is NameTaken =>
  'refused' in result;
