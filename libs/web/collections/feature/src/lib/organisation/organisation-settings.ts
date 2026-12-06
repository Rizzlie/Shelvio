import { Component, computed, inject, input } from '@angular/core';
import type { Collection } from '@shelvio/shared/contracts';
import { OrganisationStore } from '@shelvio/web/catalog/data-access';
import { OrganisationSection } from './organisation-section';

/**
 * The "Półki i tagi" tab (UI brief 3.6): the collection's shelves and its tags, two lists managed
 * the same way, from one `OrganisationStore` asked afresh each time the tab opens.
 */
@Component({
  imports: [OrganisationSection],
  providers: [OrganisationStore],
  selector: 'app-organisation-settings',
  templateUrl: './organisation-settings.html',
  styleUrl: './organisation-settings.scss',
})
export class OrganisationSettings {
  /** From the collection route's resolver, inherited by this tab's route. */
  readonly collection = input.required<Collection>();

  constructor() {
    const organisation = inject(OrganisationStore);
    organisation.forCollection(computed(() => this.collection().id));
    organisation.loadTags();
  }
}
