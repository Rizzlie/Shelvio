import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { ApplicationRef, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import * as z from 'zod';
import { withHttpResource } from './with-http-resource';

const Thing = z.object({ id: z.string(), name: z.string() });
type Thing = z.infer<typeof Thing>;

const lamp: Thing = { id: 'lamp', name: 'Lampa' };
const thingUrl = (id: string) => `/api/things/${id}`;

/** A store the way the server-data stores use the feature: an id a view hands in, one thing. */
const ThingStore = signalStore(
  withState({ thingId: undefined as string | undefined }),
  withHttpResource(
    'thing',
    ({ thingId }) => {
      const id = thingId();
      return id ? thingUrl(id) : undefined;
    },
    { parse: Thing.parse },
  ),
  withMethods((store) => ({ open: (thingId: string) => patchState(store, { thingId }) })),
);

/** The same thing on a page that shows "Nie znaleziono" when it is gone. */
const ThingPageStore = signalStore(
  withState({ thingId: 'lamp' }),
  withHttpResource('thing', ({ thingId }) => thingUrl(thingId()), {
    parse: Thing.parse,
    onNotFound: 'show404',
  }),
);

/** Suggestions: a list that reads as empty rather than failing. */
const SuggestionsStore = signalStore(
  withHttpResource('suggestions', () => '/api/suggestions', {
    parse: z.array(Thing).parse,
    defaultValue: [],
  }),
);

@Component({ template: '' })
class Blank {}

describe('withHttpResource', () => {
  let api: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideLocationMocks(),
        provideRouter([
          { path: 'things/:id', component: Blank },
          { path: '**', component: Blank },
        ]),
        ThingStore,
        ThingPageStore,
        SuggestionsStore,
      ],
    });
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  /** Lets the resource send its request, and expects exactly that one. */
  const expectRequest = (url: string) => {
    TestBed.tick();
    return api.expectOne({ method: 'GET', url });
  };
  const settled = () => TestBed.inject(ApplicationRef).whenStable();

  it('asks nothing while the request is undefined, then gives the parsed answer', async () => {
    const store = TestBed.inject(ThingStore);
    TestBed.tick();
    api.expectNone(() => true);
    expect(store.thing()).toBeUndefined();
    expect(store.thingStatus()).toBe('idle');

    store.open('lamp');
    const request = expectRequest(thingUrl('lamp'));
    expect(store.thingLoading()).toBe(true);
    request.flush({ ...lamp, extra: 'dropped by the schema' });
    await settled();

    expect(store.thing()).toEqual(lamp);
    expect(store.thingStatus()).toBe('resolved');
    expect(store.thingLoading()).toBe(false);
    expect(store.thingError()).toBeUndefined();
  });

  it('follows the request when the store’s state changes', async () => {
    const store = TestBed.inject(ThingStore);
    store.open('lamp');
    expectRequest(thingUrl('lamp')).flush(lamp);
    await settled();

    store.open('desk');
    expectRequest(thingUrl('desk')).flush({ id: 'desk', name: 'Biurko' });
    await settled();

    expect(store.thing()).toEqual({ id: 'desk', name: 'Biurko' });
  });

  it('reads as an error, with no value, when the API fails or the answer doesn’t parse', async () => {
    const store = TestBed.inject(ThingStore);
    store.open('lamp');
    expectRequest(thingUrl('lamp')).flush(null, { status: 500, statusText: 'Server Error' });
    await settled();

    expect(store.thing()).toBeUndefined();
    expect(store.thingStatus()).toBe('error');
    expect(store.thingError()).toMatchObject({ status: 500 });

    store.open('desk');
    expectRequest(thingUrl('desk')).flush({ id: 'desk' });
    await settled();

    expect(store.thing()).toBeUndefined();
    expect(store.thingError()).toBeInstanceOf(z.ZodError);
  });

  it('takes an API answer written in without asking again', async () => {
    const store = TestBed.inject(ThingStore);
    store.open('lamp');
    expectRequest(thingUrl('lamp')).flush(lamp);
    await settled();

    store.setThing({ ...lamp, name: 'Lampa biurowa' });
    TestBed.tick();

    api.expectNone(thingUrl('lamp'));
    expect(store.thing()).toEqual({ ...lamp, name: 'Lampa biurowa' });
    expect(store.thingStatus()).toBe('local');
  });

  it('asks again on reload, keeping the value until the answer', async () => {
    const store = TestBed.inject(ThingStore);
    store.open('lamp');
    expectRequest(thingUrl('lamp')).flush(lamp);
    await settled();

    store.reloadThing();
    const request = expectRequest(thingUrl('lamp'));
    expect(store.thing()).toEqual(lamp);
    expect(store.thingStatus()).toBe('reloading');
    request.flush({ ...lamp, name: 'Lampa stojąca' });
    await settled();

    expect(store.thing()).toEqual({ ...lamp, name: 'Lampa stojąca' });
  });

  it('gives the default value while loading and when the request fails', async () => {
    const store = TestBed.inject(SuggestionsStore);
    const request = expectRequest('/api/suggestions');
    expect(store.suggestions()).toEqual([]);

    request.flush(null, { status: 503, statusText: 'Unavailable' });
    await settled();

    expect(store.suggestions()).toEqual([]);
    expect(store.suggestionsStatus()).toBe('error');
  });

  it('shows "Nie znaleziono" at the address the person opened on a 404', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/things/lamp');
    TestBed.inject(ThingPageStore);

    expectRequest(thingUrl('lamp')).flush(null, { status: 404, statusText: 'Not Found' });
    await settled();

    expect(router.url).toBe('/404');
    expect(TestBed.inject(Location).path()).toBe('/things/lamp');
  });

  it('leaves a 404 as an error without the option', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/things/lamp');
    const store = TestBed.inject(ThingStore);
    store.open('lamp');

    expectRequest(thingUrl('lamp')).flush(null, { status: 404, statusText: 'Not Found' });
    await settled();

    expect(router.url).toBe('/things/lamp');
    expect(store.thingError()).toMatchObject({ status: 404 });
  });
});
