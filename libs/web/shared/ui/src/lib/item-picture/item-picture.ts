import { Component, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import type { ItemType } from '@shelvio/shared/contracts';

/** The Material Symbols icon of each item type, on the placeholder. */
const TYPE_ICONS = { book: 'menu_book', vinyl: 'album' } as const satisfies Record<
  ItemType,
  string
>;

/**
 * An item's picture in the fixed area of its type: 2:3 for a book, 1:1 for a record. Until covers
 * and photos arrive (tickets 09 and 15) it is always the placeholder: the type icon and the title.
 * Later it shows the cover, else the photo, else the placeholder.
 */
@Component({
  imports: [MatIcon],
  selector: 'app-item-picture',
  templateUrl: './item-picture.html',
  styleUrl: './item-picture.scss',
  host: { '[class]': 'itemType()' },
})
export class ItemPicture {
  readonly itemType = input.required<ItemType>();
  readonly title = input.required<string>();

  protected readonly icons = TYPE_ICONS;
}
