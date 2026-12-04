import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ABOUT_PATH } from '@shelvio/shared/contracts';

/** The small "O aplikacji" link under the sign-in card and in the sidebar's account area. */
@Component({
  imports: [RouterLink, TranslocoPipe],
  selector: 'app-about-link',
  template: `<a [routerLink]="path">{{ 'shared.about' | transloco }}</a>`,
  styles: `
    a {
      font: var(--mat-sys-label-large);
      color: var(--mat-sys-on-surface-variant);
    }

    a:hover {
      color: var(--mat-sys-on-surface);
    }
  `,
})
export class AboutLink {
  protected readonly path = ABOUT_PATH;
}
