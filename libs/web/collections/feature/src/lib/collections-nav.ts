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
  template: `
    <nav *transloco="let t; prefix: 'collections.nav'" [attr.aria-labelledby]="headingId">
      <div class="heading">
        <h2 [id]="headingId">{{ t('mine') }}</h2>
        <button mat-button type="button" (click)="openNewCollection()">
          <mat-icon fontIcon="add" />
          {{ t('new') }}
        </button>
      </div>
      <ul>
        @for (collection of collections.collections(); track collection.id) {
          <li>
            <a
              [routerLink]="link(collection.id)"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
            >
              {{ collection.name }}
            </a>
          </li>
        }
      </ul>
    </nav>
  `,
  styles: `
    .heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    h2 {
      margin: 0;
      font: var(--mat-sys-title-small);
      color: var(--mat-sys-on-surface-variant);
    }

    ul {
      margin: 4px 0 0;
      padding: 0;
      list-style: none;
    }

    a {
      display: block;
      overflow: hidden;
      padding: 8px 12px;
      border-radius: var(--mat-sys-corner-full);
      font: var(--mat-sys-body-large);
      color: var(--mat-sys-on-surface);
      text-decoration: none;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    a:hover {
      background: var(--mat-sys-surface-container-high);
    }

    a.active {
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
    }
  `,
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
