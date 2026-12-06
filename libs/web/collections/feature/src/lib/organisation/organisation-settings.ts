import { Component, computed, input } from '@angular/core';
import type { Collection } from '@shelvio/shared/contracts';
import { organisationEntries } from '@shelvio/web/catalog/data-access';
import { OrganisationSection } from './organisation-section';

/**
 * The "Półki i tagi" tab (UI brief 3.6): the collection's shelves and its tags, two lists managed
 * the same way.
 */
@Component({
  imports: [OrganisationSection],
  selector: 'app-organisation-settings',
  templateUrl: './organisation-settings.html',
  styleUrl: './organisation-settings.scss',
})
export class OrganisationSettings {
  /** From the collection route's resolver, inherited by this tab's route. */
  readonly collection = input.required<Collection>();

  private readonly collectionId = computed(() => this.collection().id);
  protected readonly shelves = organisationEntries('shelves', this.collectionId);
  protected readonly tags = organisationEntries('tags', this.collectionId);
}
