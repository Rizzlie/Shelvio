import { HttpClient, httpResource } from '@angular/common/http';
import { computed, inject, type Signal } from '@angular/core';
import { OrganisationList, Shelf } from '@shelvio/shared/contracts';
import { firstValueFrom, map } from 'rxjs';

/** A collection's shelves or its tags: the two lists of "Półki i tagi", managed the same way. */
export type OrganisationKind = 'shelves' | 'tags';

/** Where each kind lives on the API. */
const KIND_URLS = {
  shelves: {
    list: (collectionId: string) => `/api/collections/${encodeURIComponent(collectionId)}/shelves`,
    one: (id: string) => `/api/shelves/${encodeURIComponent(id)}`,
  },
  tags: {
    list: (collectionId: string) => `/api/collections/${encodeURIComponent(collectionId)}/tags`,
    one: (id: string) => `/api/tags/${encodeURIComponent(id)}`,
  },
} as const satisfies Record<
  OrganisationKind,
  { list: (collectionId: string) => string; one: (id: string) => string }
>;

/** A shelf or a tag as the API answers a create or a rename: `{ id, name }`. */
export type OrganisationEntryRef = Shelf;

/** One collection's shelves or tags, and the changes to them. */
export interface OrganisationEntries {
  /** In the API's Polish alphabetical order, each with its item count; empty until loaded. */
  readonly entries: Signal<OrganisationList>;
  /** Whether the API has answered, so an empty `entries()` really means none. */
  readonly loaded: Signal<boolean>;
  /** Adds one; refused with `shelf.nameTaken` / `tag.nameTaken` when the name is taken. */
  create(name: string): Promise<OrganisationEntryRef>;
  /** Renames one; refused like `create`. */
  rename(id: string, name: string): Promise<OrganisationEntryRef>;
  /** Deletes one: a shelf's items stay without a shelf, a tag leaves its items. */
  remove(id: string): Promise<void>;
}

/**
 * The shelves or tags of the collection in `collectionId`, asked for again after every change so
 * the order and the counts are always the API's. Asks nothing while `collectionId` holds
 * `undefined`. Call in an injection context.
 */
export function organisationEntries(
  kind: OrganisationKind,
  collectionId: Signal<string | undefined>,
): OrganisationEntries {
  const http = inject(HttpClient);
  const urls = KIND_URLS[kind];
  const list = httpResource(
    () => {
      const id = collectionId();
      return id ? urls.list(id) : undefined;
    },
    { parse: OrganisationList.parse },
  );
  /** Sends a change, asks for the list again, and hands back the API's answer. */
  const change = async <T>(request: Promise<T>): Promise<T> => {
    const answer = await request;
    list.reload();
    return answer;
  };
  const asEntry = map((body: unknown) => Shelf.parse(body));
  return {
    entries: computed(() => (list.hasValue() ? list.value() : [])),
    loaded: computed(() => list.hasValue()),
    create: (name) => {
      const id = collectionId();
      if (!id) return Promise.reject(new Error(`No collection to add ${kind} to`));
      return change(firstValueFrom(http.post(urls.list(id), { name }).pipe(asEntry)));
    },
    rename: (id, name) => change(firstValueFrom(http.patch(urls.one(id), { name }).pipe(asEntry))),
    remove: (id) => change(firstValueFrom(http.delete<void>(urls.one(id)))),
  };
}
