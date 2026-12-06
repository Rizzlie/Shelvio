import { Component, computed, inject, input, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { OrganisationEntry } from '@shelvio/shared/contracts';
import {
  type OrganisationKind,
  type OrganisationSaveResult,
  OrganisationStore,
} from '@shelvio/web/catalog/data-access';
import { errorMessageKeys } from '@shelvio/web/shared/i18n';
import { injectConfirm } from '@shelvio/web/shared/ui';
import { OrganisationNameForm } from './organisation-name-form';

/**
 * The words of each list, as keys in the `collections` scope; `nameTaken` is a full key of the
 * shared scope, for the name form.
 */
const KIND_TEXT = {
  shelves: {
    heading: marker('settings.organisation.shelves.heading', undefined, 'collections'),
    add: marker('settings.organisation.shelves.add', undefined, 'collections'),
    name: marker('settings.organisation.shelves.name', undefined, 'collections'),
    empty: marker('settings.organisation.shelves.empty', undefined, 'collections'),
    deleteTitle: marker('settings.organisation.shelves.deleteTitle', undefined, 'collections'),
    deleteMessage: marker('settings.organisation.shelves.deleteMessage', undefined, 'collections'),
    nameTaken: errorMessageKeys['shelf.nameTaken'],
  },
  tags: {
    heading: marker('settings.organisation.tags.heading', undefined, 'collections'),
    add: marker('settings.organisation.tags.add', undefined, 'collections'),
    name: marker('settings.organisation.tags.name', undefined, 'collections'),
    empty: marker('settings.organisation.tags.empty', undefined, 'collections'),
    deleteTitle: marker('settings.organisation.tags.deleteTitle', undefined, 'collections'),
    deleteMessage: marker('settings.organisation.tags.deleteMessage', undefined, 'collections'),
    nameTaken: errorMessageKeys['tag.nameTaken'],
  },
} as const satisfies Record<OrganisationKind, Record<string, string>>;

/** The delete button's word, also the confirmation's. */
const DELETE = marker('settings.organisation.delete', undefined, 'collections');

/** What `editing` holds while "+ Nowa półka" / "+ Nowy tag" is open; otherwise an entry's id. */
const NEW = 'new';

/**
 * One list of "Półki i tagi" (UI brief 3.6): each shelf or tag with its item count, "Zmień
 * nazwę" in place and "Usuń" after a confirmation, and "+ Nowa półka" / "+ Nowy tag" at the
 * bottom. One name is edited at a time. The list comes from the `OrganisationStore` the view
 * around it provides.
 */
@Component({
  imports: [MatButton, MatIcon, OrganisationNameForm, TranslocoDirective],
  selector: 'app-organisation-section',
  templateUrl: './organisation-section.html',
  styleUrl: './organisation-section.scss',
})
export class OrganisationSection {
  readonly kind = input.required<OrganisationKind>();

  private readonly organisation = inject(OrganisationStore);
  private readonly transloco = inject(TranslocoService);
  private readonly confirm = injectConfirm();

  protected readonly kindText = KIND_TEXT;
  protected readonly isNew = NEW;
  /** The entry whose name is being edited, `NEW` for a new one, or nothing. */
  protected readonly editing = signal<string | null>(null);

  /** The list, `undefined` until the API has answered, so an empty one really means none. */
  protected readonly entries = computed(() => this.organisation[this.kind()]());

  /** Saves the name being edited: a new entry, or the entry being renamed. */
  protected readonly save = (name: string): Promise<OrganisationSaveResult> => {
    const id = this.editing();
    return id === NEW || id === null
      ? this.organisation.create(this.kind(), name)
      : this.organisation.rename(this.kind(), id, name);
  };

  protected async delete({ id, name, itemCount }: OrganisationEntry): Promise<void> {
    const text = KIND_TEXT[this.kind()];
    const confirmed = await this.confirm({
      title: this.transloco.translate(`collections.${text.deleteTitle}`, { name }),
      message: this.transloco.translate(`collections.${text.deleteMessage}`, { count: itemCount }),
      cancel: this.transloco.translate('shared.actions.cancel'),
      confirm: this.transloco.translate(`collections.${DELETE}`),
      destructive: true,
    });
    if (confirmed) await this.organisation.remove(this.kind(), id);
  }
}
