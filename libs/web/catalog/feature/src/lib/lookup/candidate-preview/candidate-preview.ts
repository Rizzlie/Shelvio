import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { form } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatChip, MatChipRemove, MatChipSet } from '@angular/material/chips';
import { MatIcon } from '@angular/material/icon';
import { TranslocoDirective } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { type Candidate, type Genre, OwnershipStatus } from '@shelvio/shared/contracts';
import { ItemPicture } from '@shelvio/web/shared/ui';
import { DuplicateNotice } from '../../duplicate-notice/duplicate-notice';
import { editionIds } from '../../duplicate-notice/edition-ids';
import type { CandidateChoices } from '../../item-form/item-form-model';
import { ShelfField } from '../../item-form/organisation/shelf-field';
import { editionRows } from '../../item-page/edition-rows';
import { CREDIT_ROLE_KEYS, OWNERSHIP_STATUS_ICONS, OWNERSHIP_STATUS_KEYS } from '../../labels';

/** What the preview places the item by: its status and its shelf. */
type Placement = Pick<CandidateChoices, 'ownershipStatus' | 'shelf'>;

/** The page's context the placement starts from. */
interface PlacementContext extends Placement {
  readonly collection: string;
}

/** Rows whose value is long enough to go under its label rather than beside it. */
const STACKED: ReadonlySet<string> = new Set([marker('item.format', undefined, 'catalog')]);

/**
 * Szukaj's preview of the chosen candidate (UI brief 3.4), a narrow column beside the list on a
 * desktop and its own screen on a phone, with "Wróć do wyników" (`back`): the picture on top, the
 * title, the creators with their roles, a notice when the person has or wants the edition, the key edition fields in a card, "Status pozycji" (Mam /
 * Chcę mieć), "Półka" (with "Bez półki" and "+ Nowa półka"), the suggested genres as "sugerowany"
 * chips with ✕, then "Zapisz" (`saved`) and under it "Edytuj szczegóły" (`edited`), each with what
 * was chosen. Both wait for the full candidate (`ready`). The status and the shelf start from the
 * page's context, and the shelf again when the collection changes; the suggestions start whole
 * for each candidate.
 */
@Component({
  imports: [
    DuplicateNotice,
    ItemPicture,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatChip,
    MatChipRemove,
    MatChipSet,
    MatIcon,
    ShelfField,
    TranslocoDirective,
  ],
  selector: 'app-candidate-preview',
  templateUrl: './candidate-preview.html',
  styleUrl: './candidate-preview.scss',
})
export class CandidatePreview {
  readonly candidate = input.required<Candidate>();
  /** Where its picture is at its source, once found. */
  readonly picture = input<string | null>(null);
  /** Mam / Chcę mieć as the page opened with it. */
  readonly ownershipStatus = input.required<OwnershipStatus>();
  /** The shelf the page's context gives, `''` for "Bez półki". */
  readonly shelf = input.required<string>();
  /** "Do kolekcji"'s collection, whose shelves "Półka" offers. */
  readonly collection = input.required<string>();
  /** The genres the candidate suggests, in their list's order. */
  readonly suggestedGenres = input<readonly Genre[]>([]);
  /** Whether the full candidate is in, so it can be saved or edited. */
  readonly ready = input(true);
  /** Whether "Zapisz" is on its way. */
  readonly saving = input(false);

  readonly saved = output<CandidateChoices>();
  readonly edited = output<CandidateChoices>();
  readonly back = output<void>();

  /**
   * The status and the shelf, from the context; the shelf again for another collection, whose
   * shelves differ, while the status chosen stays unless the context's own changes.
   */
  private readonly placement = linkedSignal<PlacementContext, Placement>({
    source: () => ({
      ownershipStatus: this.ownershipStatus(),
      shelf: this.shelf(),
      collection: this.collection(),
    }),
    computation: ({ ownershipStatus, shelf }, previous) => ({
      ownershipStatus:
        previous?.source.ownershipStatus === ownershipStatus
          ? previous.value.ownershipStatus
          : ownershipStatus,
      shelf,
    }),
  });
  protected readonly placementForm = form(this.placement);
  protected readonly status = computed(() => this.placement().ownershipStatus);

  /** The ids of the suggestions taken off with ✕, for this candidate. */
  private readonly dismissed = linkedSignal<string, readonly string[]>({
    source: () => this.candidate().ref,
    computation: () => [],
  });
  protected readonly genres = computed(() =>
    this.suggestedGenres().filter(({ id }) => !this.dismissed().includes(id)),
  );
  protected readonly choices = computed((): CandidateChoices => ({
    ...this.placement(),
    genres: this.genres(),
  }));

  protected readonly subtitle = computed(() => {
    const candidate = this.candidate();
    return candidate.itemType === 'book' ? candidate.book.subtitle : null;
  });
  protected readonly edition = computed(() =>
    editionRows(this.candidate()).map((row) => ({ ...row, stacked: STACKED.has(row.label) })),
  );
  /** What tells whether the person already has or wants this edition. */
  protected readonly duplicateQuery = computed(() => {
    const candidate = this.candidate();
    return editionIds(
      candidate.itemType === 'book' ? candidate.book.isbn13 : null,
      candidate.externalIds,
    );
  });
  protected readonly discogsUrl = computed(() => {
    const candidate = this.candidate();
    return candidate.itemType === 'vinyl' ? candidate.discogsReleaseUrl : null;
  });

  protected readonly statuses = OwnershipStatus.options;
  protected readonly statusKeys = OWNERSHIP_STATUS_KEYS;
  protected readonly statusIcons = OWNERSHIP_STATUS_ICONS;
  protected readonly creditRoleKeys = CREDIT_ROLE_KEYS;

  protected setStatus(ownershipStatus: OwnershipStatus): void {
    this.placementForm.ownershipStatus().value.set(ownershipStatus);
  }

  /** ✕ on a suggested genre: the item is saved without it. */
  protected dismiss(genre: Genre): void {
    this.dismissed.update((ids) => [...ids, genre.id]);
  }
}
