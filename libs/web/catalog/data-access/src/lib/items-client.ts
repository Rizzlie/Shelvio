import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { type CreateItemRequest, Item } from '@shelvio/shared/contracts';
import { firstValueFrom, map } from 'rxjs';
import { collectionItemsUrl } from './catalog-api';

/** Changes to items, sent to the API. Reads go through `itemResolver` and `collectionItems`. */
@Injectable({ providedIn: 'root' })
export class ItemsClient {
  private readonly http = inject(HttpClient);

  /** Adds an item to a collection and answers with the item as the API stored it. */
  create(collectionId: string, body: CreateItemRequest): Promise<Item> {
    return firstValueFrom(
      this.http
        .post(collectionItemsUrl(collectionId), body)
        .pipe(map((answer) => Item.parse(answer))),
    );
  }
}
