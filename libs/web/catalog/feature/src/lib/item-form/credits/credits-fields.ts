import { CdkDrag, type CdkDragDrop, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { Component, computed, input } from '@angular/core';
import type { FieldTree } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoDirective } from '@jsverse/transloco';
import type { ItemType } from '@shelvio/shared/contracts';
import { type CreditFormModel, creatorIdOf, emptyCredit, rolesOf } from './credit-form';
import { CreditRow } from './credit-row/credit-row';

/**
 * "Twórcy" (UI brief 3.5 section 2): one row per credit in the printed order, reordered by
 * dragging a row's handle, and "+ Dodaj twórcę" for another row. Each row is a `CreditRow`.
 */
@Component({
  imports: [CdkDrag, CdkDropList, CreditRow, MatButton, MatIcon, TranslocoDirective],
  selector: 'app-credits-fields',
  templateUrl: './credits-fields.html',
  styleUrl: './credits-fields.scss',
})
export class CreditsFields {
  readonly credits = input.required<FieldTree<CreditFormModel[]>>();
  readonly itemType = input.required<ItemType>();

  protected readonly roles = computed(() => rolesOf(this.itemType()));

  /** The existing creators the rows credit, which no row offers again. */
  protected readonly taken = computed(
    () =>
      new Set(
        this.credits()()
          .value()
          .map(creatorIdOf)
          .filter((id) => id !== undefined),
      ),
  );

  protected add(): void {
    this.change((credits) => [...credits, emptyCredit(this.itemType())]);
  }

  protected remove(index: number): void {
    this.change((credits) => credits.filter((_, i) => i !== index));
  }

  protected move({ previousIndex, currentIndex }: CdkDragDrop<unknown>): void {
    this.change((credits) => {
      const moved = [...credits];
      moveItemInArray(moved, previousIndex, currentIndex);
      return moved;
    });
  }

  /** Changes the rows as the person asked, which no `[formField]` marks, so this does. */
  private change(next: (credits: CreditFormModel[]) => CreditFormModel[]): void {
    const credits = this.credits()();
    credits.value.update(next);
    credits.markAsDirty();
  }
}
