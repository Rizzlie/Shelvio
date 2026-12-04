import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import type { ResolveFn } from '@angular/router';
import { Collection } from '@shelvio/shared/contracts';
import { map } from 'rxjs';
import { collectionUrl } from './collections-api';

/**
 * The collection named by the route's `collectionId`. An unknown, deleted or someone else's
 * collection is a 404, which the app's navigation error handler shows as "Nie znaleziono".
 */
export const collectionResolver: ResolveFn<Collection> = (route) =>
  inject(HttpClient)
    .get(collectionUrl(route.paramMap.get('collectionId') ?? ''))
    .pipe(map((body) => Collection.parse(body)));
