import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { patchState, signalMethod, signalStore, withMethods, withState } from '@ngrx/signals';
import {
  type CreateItemRequest,
  Item,
  type MarkOwnedRequest,
  type MoveItem,
  type SetPhoto,
  type UpdateItemRequest,
} from '@shelvio/shared/contracts';
import { withHttpResource } from '@shelvio/web/shared/server-data';
import { firstValueFrom, map, type Observable } from 'rxjs';
import {
  collectionItemsUrl,
  itemPhotoUrl,
  itemUrl,
  markOwnedUrl,
  moveItemUrl,
} from './catalog-api';

const asItem = map((answer: unknown) => Item.parse(answer));

/**
 * One item and every change to it (ADR 0006), for the pages under one route: provide it in the
 * route's `providers` (an item's page and "Edytuj pozycję" share it; "Dodaj pozycję" only adds
 * through it). `item()` is `undefined` until the API has answered; an unknown, deleted or someone
 * else's item is a 404 in `itemError()`, which the route's frame shows as "Nie znaleziono" (the
 * store outlives the page, so it doesn't navigate itself). Nothing is asked until `forItem` names
 * an item.
 */
export const ItemStore = signalStore(
  withState({ itemId: undefined as string | undefined }),
  withHttpResource(
    'item',
    ({ itemId }) => {
      const id = itemId();
      return id ? itemUrl(id) : undefined;
    },
    { parse: Item.parse },
  ),
  withMethods((store, http = inject(HttpClient)) => {
    /** The held item's id, for a change to it; refused before `forItem` has named one. */
    const heldId = (change: string): string => {
      const id = store.itemId();
      if (!id) throw new Error(`No item to ${change}: connect one with forItem first`);
      return id;
    };

    /** Writes the API's answer to a change into the store, so the item's page shows it at once. */
    const hold = async (answer: Observable<unknown>): Promise<Item> => {
      const item = await firstValueFrom(answer.pipe(asItem));
      store.setItem(item);
      return item;
    };

    return {
      /**
       * The item to hold. Connect it once each time the item is opened (the route's frame does):
       * the route keeps the store after the item is left, so naming the item it already holds asks
       * for it again, and a reopened item shows other people's changes, or "Nie znaleziono" again.
       */
      forItem: signalMethod((itemId: string) => {
        if (itemId === store.itemId()) store.reloadItem();
        else patchState(store, { itemId });
      }),
      /**
       * Replaces every editable field of the held item (its type stays) and writes the API's answer
       * into the store, so its page shows the edit without asking again.
       */
      async update(body: UpdateItemRequest): Promise<Item> {
        return hold(http.put(itemUrl(heldId('update')), body));
      },
      /**
       * "Mam to": the held wanted item becomes owned with these purchase details, and the API's
       * answer goes into the store, so its page shows Mam without asking again.
       */
      async markOwned(body: MarkOwnedRequest): Promise<Item> {
        return hold(http.post(markOwnedUrl(heldId('mark owned')), body));
      },
      /**
       * "Przenieś": the held item moves to another collection, and the API's answer goes into the
       * store, so its page shows the new collection, shelf and tags without asking again.
       */
      async move(body: MoveItem): Promise<Item> {
        return hold(http.post(moveItemUrl(heldId('move')), body));
      },
      /**
       * The held item's photo becomes one uploaded with `PhotoUploadStore` (the one it replaces is
       * only unlinked), and the API's answer goes into the store.
       */
      async setPhoto(body: SetPhoto): Promise<Item> {
        return hold(http.put(itemPhotoUrl(heldId('set the photo of')), body));
      },
      /** The held item no longer has a photo; the API's answer goes into the store. */
      async removePhoto(): Promise<Item> {
        return hold(http.delete(itemPhotoUrl(heldId('remove the photo of'))));
      },
      /** Deletes the held item; from then on it is "Nie znaleziono" everywhere. */
      async remove(): Promise<void> {
        await firstValueFrom(http.delete<void>(itemUrl(heldId('remove'))));
      },
      /**
       * Adds an item to a collection and answers with it as the API stored it. The store keeps
       * what it holds: "Dodaj pozycję" starts its form over for the next item.
       */
      create(collectionId: string, body: CreateItemRequest): Promise<Item> {
        return firstValueFrom(http.post(collectionItemsUrl(collectionId), body).pipe(asItem));
      },
    };
  }),
);
