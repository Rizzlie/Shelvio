import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, RouterOutlet } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { injectAddItemContext, showItemCollection } from './add-item-context';

const DOM = '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e60';
const PLYTY = '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e61';

@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class Frame {}

@Component({ template: '' })
class Page {}

/** An item's frame: shows the item's collection, Płyty, as its page does. */
@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class ItemFrame {
  constructor() {
    showItemCollection(signal(PLYTY));
  }
}

describe('injectAddItemContext', () => {
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'collections/:collectionId',
            component: Frame,
            children: [
              { path: '', component: Page },
              { path: 'settings', component: Page },
            ],
          },
          {
            path: 'items/:itemId',
            component: ItemFrame,
            children: [{ path: '', component: Page }],
          },
          { path: 'elsewhere', component: Page },
        ]),
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  const context = () => TestBed.runInInjectionContext(injectAddItemContext);

  it('starts from the collection a page shows, also on a page below it', async () => {
    const add = context();

    await harness.navigateByUrl(`/collections/${DOM}`);
    expect(add()).toEqual({ collection: DOM });

    await harness.navigateByUrl(`/collections/${PLYTY}/settings`);
    expect(add()).toEqual({ collection: PLYTY });
  });

  it('starts from the collection of the item on screen, and from none once it is left', async () => {
    const add = context();

    await harness.navigateByUrl('/items/1');
    expect(add()).toEqual({ collection: PLYTY });

    await harness.navigateByUrl('/elsewhere');
    expect(add()).toEqual({});
  });
});
