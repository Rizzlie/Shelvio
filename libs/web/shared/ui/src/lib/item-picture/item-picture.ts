import { Component, computed, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { ItemType, Picture } from '@shelvio/shared/contracts';

/** The Material Symbols icon of each item type, on the placeholder. */
const TYPE_ICONS = { book: 'menu_book', vinyl: 'album' } as const satisfies Record<
  ItemType,
  string
>;

/**
 * How big the picture is shown: `thumb` fills its type's fixed area (2:3 for a book, 1:1 for a
 * record) with the 480 px variant, for lists and dialogs; `large` takes the picture's own shape
 * with the 1200 px variant, for the item page.
 */
export type PictureSize = 'thumb' | 'large';

/**
 * An item's picture: the cover, else the photo, else the placeholder (the type icon and the
 * title) in its type's fixed area. Pass only `photo` to show the photo whatever the cover.
 */
@Component({
  imports: [MatIcon, TranslocoPipe],
  selector: 'app-item-picture',
  templateUrl: './item-picture.html',
  styleUrl: './item-picture.scss',
  host: { '[class]': 'hostClasses()' },
})
export class ItemPicture {
  readonly itemType = input.required<ItemType>();
  readonly title = input.required<string>();
  readonly cover = input<Picture | null>(null);
  readonly photo = input<Picture | null>(null);
  readonly size = input<PictureSize>('thumb');

  /** What is shown, and what the screen reader hears it is. */
  protected readonly shown = computed(() => {
    const cover = this.cover();
    if (cover) return { picture: cover, label: marker('shared.picture.cover') };
    const photo = this.photo();
    return photo ? { picture: photo, label: marker('shared.picture.photo') } : undefined;
  });

  protected readonly url = computed(() => {
    const picture = this.shown()?.picture;
    return picture && (this.size() === 'large' ? picture.largeUrl : picture.thumbUrl);
  });

  /** A large picture keeps its own shape; everything else fills the type's fixed area. */
  protected readonly hostClasses = computed(() =>
    this.size() === 'large' && this.shown() ? 'large' : this.itemType(),
  );

  protected readonly icons = TYPE_ICONS;
}
