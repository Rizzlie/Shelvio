import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatIcon } from '@angular/material/icon';
import { TranslocoDirective } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { type Candidate, OwnershipStatus } from '@shelvio/shared/contracts';
import { ItemPicture } from '@shelvio/web/shared/ui';
import { editionRows } from '../../item-page/edition-rows';
import { CREDIT_ROLE_KEYS, OWNERSHIP_STATUS_ICONS, OWNERSHIP_STATUS_KEYS } from '../../labels';

/** Rows whose value is long enough to go under its label rather than beside it. */
const STACKED: ReadonlySet<string> = new Set([marker('item.format', undefined, 'catalog')]);

/**
 * Szukaj's preview of the chosen candidate (UI brief 3.4), a narrow column beside the list on a
 * desktop and its own screen on a phone, with "Wróć do wyników" (`back`): the picture on top, the
 * title, the creators with their roles, the key edition fields in a card, "Status pozycji" (Mam /
 * Chcę mieć), then "Zapisz" (`saved`) and under it "Edytuj szczegóły" (`edited`), each with the
 * chosen status. Both wait for the full candidate (`ready`).
 */
@Component({
  imports: [
    ItemPicture,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatIcon,
    TranslocoDirective,
  ],
  selector: 'app-candidate-preview',
  templateUrl: './candidate-preview.html',
  styleUrl: './candidate-preview.scss',
})
export class CandidatePreview {
  readonly candidate = input.required<Candidate>();
  /** Mam / Chcę mieć as the page opened with it. */
  readonly ownershipStatus = input.required<OwnershipStatus>();
  /** Whether the full candidate is in, so it can be saved or edited. */
  readonly ready = input(true);
  /** Whether "Zapisz" is on its way. */
  readonly saving = input(false);

  readonly saved = output<OwnershipStatus>();
  readonly edited = output<OwnershipStatus>();
  readonly back = output<void>();

  protected readonly status = linkedSignal(() => this.ownershipStatus());
  protected readonly subtitle = computed(() => {
    const candidate = this.candidate();
    return candidate.itemType === 'book' ? candidate.book.subtitle : null;
  });
  protected readonly edition = computed(() =>
    editionRows(this.candidate()).map((row) => ({ ...row, stacked: STACKED.has(row.label) })),
  );
  protected readonly discogsUrl = computed(() => {
    const candidate = this.candidate();
    return candidate.itemType === 'vinyl' ? candidate.discogsReleaseUrl : null;
  });

  protected readonly statuses = OwnershipStatus.options;
  protected readonly statusKeys = OWNERSHIP_STATUS_KEYS;
  protected readonly statusIcons = OWNERSHIP_STATUS_ICONS;
  protected readonly creditRoleKeys = CREDIT_ROLE_KEYS;
}
