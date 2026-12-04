import { Component, computed, inject, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import type { Collection } from '@shelvio/shared/contracts';
import { collectionSettingsLink, CollectionsStore } from '@shelvio/web/collections/data-access';
import { ROLE_KEYS } from './role-keys';

/**
 * The collection route's page until `mvp-browse` replaces it: the name, the person's role, the
 * settings link and "Dodaj". Items arrive with "Dodaj pozycję" (ticket 02), so for now every
 * collection is empty and both add buttons wait for it.
 */
@Component({
  imports: [MatButton, MatIcon, RouterLink, TranslocoDirective],
  selector: 'app-collection-page',
  templateUrl: './collection-page.html',
  styleUrl: './collection-page.scss',
})
export class CollectionPage {
  /** From the route's resolver; an inaccessible collection never gets here (404 instead). */
  readonly collection = input.required<Collection>();

  private readonly collections = inject(CollectionsStore);

  /** The collection as the sidebar now knows it, so a rename shows here without a reload. */
  protected readonly current = computed(() => this.collections.latest(this.collection()));
  protected readonly roleKey = computed(() => ROLE_KEYS[this.current().role]);
  protected readonly settingsLink = computed(() => collectionSettingsLink(this.current().id));
}
