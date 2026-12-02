import { Component, computed, input, output } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Me } from '@shelvio/shared/contracts';

/** "Anna Kowalska" → "AK"; with no name, the email's first letter. */
function initialsOf({ name, email }: Me): string {
  const words = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  const letters = words.length > 0 ? [words[0], words.at(-1) ?? ''] : [email];
  return [...new Set(letters)]
    .map((word) => word.charAt(0))
    .join('')
    .toLocaleUpperCase('pl-PL');
}

/**
 * The sidebar's account row: avatar (Google's picture, or initials), name and email, and the
 * sign-out icon. A missing name is hidden, not replaced.
 */
@Component({
  imports: [MatIconButton, MatIcon, MatTooltip, TranslocoPipe],
  selector: 'app-account-panel',
  template: `
    @if (me().avatarUrl; as avatarUrl) {
      <img class="avatar" [src]="avatarUrl" alt="" referrerpolicy="no-referrer" />
    } @else {
      <span class="avatar" aria-hidden="true">{{ initials() }}</span>
    }
    <div class="who">
      @if (me().name; as name) {
        <span class="name">{{ name }}</span>
      }
      <span class="email">{{ me().email }}</span>
    </div>
    <button
      mat-icon-button
      type="button"
      [attr.aria-label]="'shared.signOut' | transloco"
      [matTooltip]="'shared.signOut' | transloco"
      (click)="signOut.emit()"
    >
      <mat-icon fontIcon="logout" />
    </button>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .avatar {
      flex: none;
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      object-fit: cover;
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface);
      font: var(--mat-sys-title-small);
    }

    .who {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
    }

    .name,
    .email {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .name {
      font: var(--mat-sys-title-small);
      color: var(--mat-sys-on-surface);
    }

    .email {
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class AccountPanel {
  readonly me = input.required<Me>();
  readonly signOut = output();

  protected readonly initials = computed(() => initialsOf(this.me()));
}
