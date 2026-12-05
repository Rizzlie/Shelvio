import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { type CreateItemRequest, Item, type UpdateItemRequest } from '@shelvio/shared/contracts';
import { firstValueFrom, map } from 'rxjs';
import { collectionItemsUrl, itemUrl } from './catalog-api';

const asItem = map((answer: unknown) => Item.parse(answer));

/** Changes to items, sent to the API. Reads go through `itemResolver` and `collectionItems`. */
@Injectable({ providedIn: 'root' })
export class ItemsClient {
  private readonly http = inject(HttpClient);

  /** Adds an item to a collection and answers with the item as the API stored it. */
  create(collectionId: string, body: CreateItemRequest): Promise<Item> {
    return firstValueFrom(this.http.post(collectionItemsUrl(collectionId), body).pipe(asItem));
  }

  /**
   * Replaces every editable field of an item (its type stays) and answers with the item as the
   * API stored it.
   */
  update(id: string, body: UpdateItemRequest): Promise<Item> {
    return firstValueFrom(this.http.put(itemUrl(id), body).pipe(asItem));
  }

  /** Deletes an item; from then on it is "Nie znaleziono" everywhere. */
  remove(id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(itemUrl(id)));
  }
}
