import { Component, inject, input, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { OrganisationEntry } from '@shelvio/shared/contracts';
import type { OrganisationEntries, OrganisationKind } from '@shelvio/web/catalog/data-access';
import { errorMessageKeys } from '@shelvio/web/shared/i18n';
import { injectConfirm } from '@shelvio/web/shared/ui';
import { OrganisationNameForm } from './organisation-name-form';

/** The words of each list, as full translation keys. */
const KIND_TEXT = {
  shelves: {
    heading: marker('collections.settings.organisation.shelves.heading'),
    add: marker('collections.settings.organisation.shelves.add'),
    name: marker('collections.settings.organisation.shelves.name'),
    empty: marker('collections.settings.organisation.shelves.empty'),
    deleteTitle: marker('collections.settings.organisation.shelves.deleteTitle'),
    deleteMessage: marker('collections.settings.organisation.shelves.deleteMessage'),
    nameTaken: errorMessageKeys['shelf.nameTaken'],
  },
  tags: {
    heading: marker('collections.settings.organisation.tags.heading'),
    add: marker('collections.settings.organisation.tags.add'),
    name: marker('collections.settings.organisation.tags.name'),
    empty: marker('collections.settings.organisation.tags.empty'),
    deleteTitle: marker('collections.settings.organisation.tags.deleteTitle'),
    deleteMessage: marker('collections.settings.organisation.tags.deleteMessage'),
    nameTaken: errorMessageKeys['tag.nameTaken'],
  },
} as const satisfies Record<OrganisationKind, Record<string, string>>;

/** What `editing` holds while "+ Nowa półka" / "+ Nowy tag" is open; otherwise an entry's id. */
const NEW = 'new';

/**
 * One list of "Półki i tagi" (UI brief 3.6): each shelf or tag with its item count, "Zmień
 * nazwę" in place and "Usuń" after a confirmation, and "+ Nowa półka" / "+ Nowy tag" at the
 * bottom. One name is edited at a time.
 */
@Component({
  imports: [MatButton, MatIcon, OrganisationNameForm, TranslocoDirective],
  selector: 'app-organisation-section',
  templateUrl: './organisation-section.html',
  styleUrl: './organisation-section.scss',
})
export class OrganisationSection {
  readonly kind = input.required<OrganisationKind>();
  readonly entries = input.required<OrganisationEntries>();

  private readonly transloco = inject(TranslocoService);
  private readonly confirm = injectConfirm();

  protected readonly kindText = KIND_TEXT;
  protected readonly isNew = NEW;
  /** The entry whose name is being edited, `NEW` for a new one, or nothing. */
  protected readonly editing = signal<string | null>(null);

  /** Saves the name being edited: a new entry, or the entry being renamed. */
  protected readonly save = (name: string): Promise<unknown> => {
    const id = this.editing();
    return id === NEW || id === null
      ? this.entries().create(name)
      : this.entries().rename(id, name);
  };

  protected async delete({ id, name, itemCount }: OrganisationEntry): Promise<void> {
    const text = KIND_TEXT[this.kind()];
    const confirmed = await this.confirm({
      title: this.transloco.translate(text.deleteTitle, { name }),
      message: this.transloco.translate(text.deleteMessage, { count: itemCount }),
      cancel: this.transloco.translate('shared.actions.cancel'),
      confirm: this.transloco.translate('collections.settings.organisation.delete'),
      destructive: true,
    });
    if (confirmed) await this.entries().remove(id);
  }
}
