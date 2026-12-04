import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import type { ResolveFn } from '@angular/router';
import { Item } from '@shelvio/shared/contracts';
import { map } from 'rxjs';
import { itemUrl } from './catalog-api';

/**
 * The item named by the route's `itemId`. An unknown, deleted or someone else's item is a 404,
 * which the app's navigation error handler shows as "Nie znaleziono".
 */
export const itemResolver: ResolveFn<Item> = (route) =>
  inject(HttpClient)
    .get(itemUrl(route.paramMap.get('itemId') ?? ''))
    .pipe(map((body) => Item.parse(body)));
