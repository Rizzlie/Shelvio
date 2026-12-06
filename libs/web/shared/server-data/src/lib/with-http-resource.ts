import { HttpErrorResponse, httpResource, type HttpResourceRequest } from '@angular/common/http';
import { computed, effect, inject, type ResourceStatus, type Signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  signalStoreFeature,
  withHooks,
  withMethods,
  withProps,
  type EmptyFeatureResult,
  type SignalStoreFeature,
  type SignalStoreFeatureResult,
  type StateSignals,
} from '@ngrx/signals';

/** What a store gives `request`: its state signals, props and methods declared so far. */
export type StoreMembers<Input extends SignalStoreFeatureResult> = StateSignals<Input['state']> &
  Input['props'] &
  Input['methods'];

/** What to ask the API for: a URL, a full request, or `undefined` to ask nothing for now. */
export type ServerDataRequest = string | HttpResourceRequest | undefined;

/** How `withHttpResource` reads and handles the answer. */
export interface ServerDataOptions<T> {
  /** Turns the raw JSON into `T`, rejecting what doesn't fit: a Zod schema's `parse`. */
  readonly parse: (raw: unknown) => T;
  /**
   * The value while nothing has answered and when the request fails, so a failure reads as an
   * empty answer (suggestions) instead of an error.
   */
  readonly defaultValue?: NoInfer<T>;
  /**
   * `'show404'`: when the request answers 404, show "Nie znaleziono" at the address the person
   * opened. Without it a 404 is just an error. For a store that belongs to one page.
   */
  readonly onNotFound?: 'show404';
}

/** The members `withHttpResource(name, …)` adds under `name`, e.g. for `'item'`. */
export type ServerDataProps<Name extends string, Value> = {
  /** `item()`: the parsed answer; `undefined` (or `defaultValue`) until there is one, or on error. */
  readonly [K in Name]: Signal<Value>;
} & {
  /** `itemStatus()`: Angular's resource status (`idle`, `loading`, `resolved`, `error`, …). */
  readonly [K in `${Name}Status`]: Signal<ResourceStatus>;
} & {
  /** `itemLoading()`: whether a request is on its way, the first one or a reload. */
  readonly [K in `${Name}Loading`]: Signal<boolean>;
} & {
  /** `itemError()`: why the last request failed (an `HttpErrorResponse`, a parse error), if it did. */
  readonly [K in `${Name}Error`]: Signal<Error | undefined>;
};

/** The methods `withHttpResource(name, …)` adds, e.g. `setItem` and `reloadItem` for `'item'`. */
export type ServerDataMethods<Name extends string, T> = {
  /** `setItem(answer)`: writes an API answer (to a save, say) in without asking again. */
  readonly [K in `set${Capitalize<Name>}`]: (value: T) => void;
} & {
  /** `reloadItem()`: asks again with the same request, keeping the value until the answer. */
  readonly [K in `reload${Capitalize<Name>}`]: () => void;
};

/**
 * What the feature adds to a store. Returned as `SignalStoreFeature<Input, ServerDataResult<…>>`
 * so that `signalStore` reads the members from its type arguments; a wrapping alias hides them.
 */
export type ServerDataResult<Name extends string, T, Value> = {
  state: EmptyFeatureResult['state'];
  props: ServerDataProps<Name, Value>;
  methods: ServerDataMethods<Name, T>;
};

/** The name of each member, from the name the store chose. */
const memberNames = (name: string) => {
  const capitalised = `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
  return {
    value: name,
    status: `${name}Status`,
    loading: `${name}Loading`,
    error: `${name}Error`,
    set: `set${capitalised}`,
    reload: `reload${capitalised}`,
  } as const;
};

/** `httpResource` takes a URL and a full request through different overloads; give it one. */
const asHttpRequest = (request: ServerDataRequest): HttpResourceRequest | undefined =>
  typeof request === 'string' ? { url: request } : request;

/**
 * Shows "Nie znaleziono" at the address the person opened: `/404` stands for any address the
 * routes don't match, and `browserUrl` keeps the one opened.
 */
export const show404 = (router: Router): Promise<boolean> =>
  router.navigateByUrl('/404', { browserUrl: router.url });

const isNotFound = (error: Error | undefined) =>
  error instanceof HttpErrorResponse && error.status === 404;

/** What a store does when its request answers 404, by `options.onNotFound`. */
const notFoundHandlers = {
  show404: (error: Signal<Error | undefined>) => {
    const router = inject(Router);
    effect(() => {
      if (isNotFound(error())) void show404(router);
    });
  },
} satisfies Record<
  NonNullable<ServerDataOptions<unknown>['onNotFound']>,
  (error: Signal<Error | undefined>) => void
>;

/**
 * Server data in a signal store, over Angular's `httpResource` (ADR 0006). `request` reads the
 * store, so the request follows its state (an id a view connected through a `signalMethod`), and
 * asks nothing while it returns `undefined`. The answer is parsed with `options.parse`, and the
 * store gets `name`, `${name}Status`, `${name}Loading`, `${name}Error`, `set${Name}` and
 * `reload${Name}`; the resource itself stays private.
 *
 * ```ts
 * signalStore(
 *   withState({ itemId: undefined as string | undefined }),
 *   withHttpResource(
 *     'item',
 *     ({ itemId }) => {
 *       const id = itemId();
 *       return id ? itemUrl(id) : undefined;
 *     },
 *     { parse: Item.parse, onNotFound: 'show404' },
 *   ),
 * );
 * ```
 */
export function withHttpResource<
  Input extends SignalStoreFeatureResult,
  const Name extends string,
  T,
>(
  name: Name,
  request: (store: StoreMembers<Input>) => ServerDataRequest,
  options: ServerDataOptions<T> & { readonly defaultValue: NoInfer<T> },
): SignalStoreFeature<Input, ServerDataResult<Name, T, T>>;
export function withHttpResource<
  Input extends SignalStoreFeatureResult,
  const Name extends string,
  T,
>(
  name: Name,
  request: (store: StoreMembers<Input>) => ServerDataRequest,
  options: ServerDataOptions<T>,
): SignalStoreFeature<Input, ServerDataResult<Name, T, T | undefined>>;
export function withHttpResource<
  Input extends SignalStoreFeatureResult,
  const Name extends string,
  T,
>(
  name: Name,
  request: (store: StoreMembers<Input>) => ServerDataRequest,
  { parse, defaultValue, onNotFound }: ServerDataOptions<T>,
): SignalStoreFeature<Input, ServerDataResult<Name, T, T | undefined>> {
  const names = memberNames(name);
  const resourceKey = Symbol(name);

  const feature = signalStoreFeature(
    withProps((store) => {
      const resource = httpResource(() => asHttpRequest(request(store as StoreMembers<Input>)), {
        parse,
        defaultValue,
        debugName: name,
      });
      return {
        [resourceKey]: resource,
        // An errored resource throws on `value()`; it reads as `defaultValue` instead.
        [names.value]: computed(() => (resource.hasValue() ? resource.value() : defaultValue)),
        [names.status]: resource.status,
        [names.loading]: resource.isLoading,
        [names.error]: resource.error,
      };
    }),
    withMethods((store) => {
      const resource = store[resourceKey];
      return {
        [names.set]: (value: T) => resource.set(value),
        [names.reload]: () => void resource.reload(),
      };
    }),
    withHooks((store) => ({
      onInit: onNotFound && (() => notFoundHandlers[onNotFound](store[resourceKey].error)),
    })),
  );

  // The members are keyed by `name` at run time, which the inferred type can't follow.
  return feature as unknown as SignalStoreFeature<Input, ServerDataResult<Name, T, T | undefined>>;
}
