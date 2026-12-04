import { Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { collectionLink, CollectionsStore } from '@shelvio/web/collections/data-access';
import { collectionsScope } from './collections-scope';
import { NewCollectionDialog } from './new-collection-dialog';

/**
 * The sidebar's "Moje kolekcje": the signed-in person's collections in Polish alphabetical order,
 * each opening its collection, and "+ Nowa", which opens "Nowa kolekcja".
 */
@Component({
  imports: [MatButton, MatIcon, RouterLink, RouterLinkActive, TranslocoDirective],
  providers: [collectionsScope],
  selector: 'app-collections-nav',
  templateUrl: './collections-nav.html',
  styleUrl: './collections-nav.scss',
})
export class CollectionsNav {
  protected readonly collections = inject(CollectionsStore);
  private readonly dialog = inject(MatDialog);

  protected readonly headingId = 'collections-nav-heading';
  protected readonly link = collectionLink;

  protected openNewCollection(): void {
    this.dialog.open(NewCollectionDialog, { width: '28rem' });
  }
}
