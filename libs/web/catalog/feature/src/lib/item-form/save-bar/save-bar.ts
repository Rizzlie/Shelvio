import { Component, input, output } from '@angular/core';
import type { FieldTree } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoDirective } from '@jsverse/transloco';

/**
 * The item form's sticky bottom bar (UI brief 3.5): "Niezapisane zmiany" while the form is dirty,
 * "Anuluj" and "Zapisz". Put it inside the `<form>`: "Zapisz" submits it, and "Anuluj" only
 * reports `cancelled`, so the page decides where to go.
 */
@Component({
  imports: [MatButton, MatIcon, TranslocoDirective],
  selector: 'app-save-bar',
  templateUrl: './save-bar.html',
  styleUrl: './save-bar.scss',
})
export class SaveBar {
  readonly form = input.required<FieldTree<unknown>>();
  readonly cancelled = output();
}
