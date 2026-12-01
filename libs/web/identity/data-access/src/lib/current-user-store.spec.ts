import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Me } from '@shelvio/shared/contracts';
import { CurrentUserStore } from './current-user-store';

@Component({ template: '' })
class Page {}

const ada: Me = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e5f',
  email: 'ada@example.com',
  name: 'Ada Lovelace',
  avatarUrl: null,
};

describe('CurrentUserStore.signOut', () => {
  let api: HttpTestingController;
  let store: InstanceType<typeof CurrentUserStore>;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'login', component: Page },
          { path: '', component: Page },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    await (await RouterTestingHarness.create()).navigateByUrl('/');
    api = TestBed.inject(HttpTestingController);
    store = TestBed.inject(CurrentUserStore);
    const loading = store.load();
    api.expectOne('/api/me').flush(ada);
    await loading;
  });

  afterEach(() => api.verify());

  it('ends the session on the API, forgets the person and goes to the sign-in screen', async () => {
    const signingOut = store.signOut();
    api
      .expectOne({ method: 'POST', url: '/api/auth/sign-out' })
      .flush(null, { status: 204, statusText: 'No Content' });
    await signingOut;

    expect(store.me()).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it('stays signed in when the API could not sign out', async () => {
    const signingOut = store.signOut();
    api
      .expectOne('/api/auth/sign-out')
      .flush(null, { status: 503, statusText: 'Service Unavailable' });

    await expect(signingOut).rejects.toMatchObject({ status: 503 });
    expect(store.me()).toEqual(ada);
    expect(TestBed.inject(Router).url).toBe('/');
  });
});
