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
  template: `
    <ng-container *transloco="let t; prefix: 'collections'">
      <header>
        <div class="title">
          <h1>{{ current().name }}</h1>
          <span class="role">{{ t(roleKey()) }}</span>
        </div>
        <a mat-button [routerLink]="settingsLink()">
          <mat-icon fontIcon="settings" />
          {{ t('page.settings') }}
        </a>
        <button mat-flat-button type="button" disabled>
          <mat-icon fontIcon="add" />
          {{ t('page.add') }}
        </button>
      </header>
      <section class="empty">
        <p>{{ t('page.empty') }}</p>
        <button mat-stroked-button type="button" disabled>{{ t('page.addFirst') }}</button>
      </section>
    </ng-container>
  `,
  styles: `
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
    }

    .title {
      display: flex;
      /* Room for the name first; on a phone the buttons wrap below it. */
      flex: 1 1 16rem;
      align-items: baseline;
      gap: 12px;
      min-width: 0;
    }

    h1 {
      margin: 0;
      overflow-wrap: anywhere;
      font: var(--mat-sys-headline-medium);
      color: var(--mat-sys-on-surface);
    }

    .role {
      flex: none;
      padding: 2px 10px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--mat-sys-corner-small);
      font: var(--mat-sys-label-medium);
      color: var(--mat-sys-on-surface-variant);
    }

    .empty {
      display: grid;
      justify-items: center;
      gap: 16px;
      margin-top: 64px;
      text-align: center;
    }

    .empty p {
      margin: 0;
      font: var(--mat-sys-title-medium);
      color: var(--mat-sys-on-surface-variant);
    }
  `,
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
