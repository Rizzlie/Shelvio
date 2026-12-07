import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, RouterOutlet } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Collection } from '@shelvio/shared/contracts';
import { provideI18n } from '@shelvio/web/shared/i18n';
import { AddItemButton } from './add-item-button';

const dom: Collection = { id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e60', name: 'Dom', role: 'owner' };
const plyty: Collection = {
  id: '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e61',
  name: 'Płyty',
  role: 'owner',
};

/** The shell: "Dodaj" outside the outlet the pages render in. */
@Component({
  imports: [AddItemButton, RouterOutlet],
  template: '<app-add-item-button /><router-outlet />',
})
class Shell {}

@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class Frame {}

@Component({ template: '' })
class Page {}

describe('AddItemButton', () => {
  let harness: RouterTestingHarness;
  let api: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideI18n(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: '',
            component: Shell,
            children: [
              {
                path: 'collections/:collectionId',
                component: Frame,
                children: [
                  { path: '', component: Page },
                  { path: 'settings', component: Page },
                ],
              },
              { path: 'items/:itemId', component: Page },
            ],
          },
        ]),
      ],
    });
    api = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => api.verify());

  /**
   * Opens `url` and gives where "Dodaj" leads. The button renders once its lazy translation scope
   * has loaded; the person's collections it asks for once are answered then.
   */
  async function addLinkOn(url: string): Promise<string | null> {
    await harness.navigateByUrl(url);
    const link = await vi.waitFor(() => {
      harness.detectChanges();
      const a = (harness.fixture.nativeElement as HTMLElement).querySelector('a');
      if (!a) throw new Error('"Dodaj" is not rendered yet');
      return a;
    });
    for (const list of api.match({ method: 'GET', url: '/api/collections' })) {
      list.flush([dom, plyty]);
    }
    harness.detectChanges();
    return link.getAttribute('href');
  }

  it('opens "Dodaj pozycję" in the collection on screen, also on a page below it', async () => {
    expect(await addLinkOn(`/collections/${dom.id}`)).toBe(`/add?collection=${dom.id}`);
    expect(await addLinkOn(`/collections/${plyty.id}/settings`)).toBe(
      `/add?collection=${plyty.id}`,
    );
  });

  it('opens "Dodaj pozycję" with no collection outside one, an item\'s page included', async () => {
    await addLinkOn(`/collections/${dom.id}`);

    expect(await addLinkOn('/items/1')).toBe('/add');
  });
});
