import { Component, inject, input } from '@angular/core';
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
  /** From the collection route's `:collectionId`, inherited by this tab's route. */
  readonly collectionId = input.required<string>();

  constructor() {
    const organisation = inject(OrganisationStore);
    organisation.forCollection(this.collectionId);
    organisation.loadTags();
  }
}
