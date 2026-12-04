import {
  EnvironmentProviders,
  inject,
  makeEnvironmentProviders,
  provideEnvironmentInitializer,
} from '@angular/core';
import { MatIconRegistry } from '@angular/material/icon';

/**
 * `<mat-icon fontIcon="add">` draws Material Symbols (loaded from Google Fonts in `index.html`).
 * The font picks a glyph from the icon's name (a ligature), so the set also carries
 * `mat-ligature-font`: it makes Material write `fontIcon` as text rather than add it as a class.
 */
const iconFontSet = ['material-symbols-outlined', 'mat-ligature-font'] as const;

/**
 * The theme's runtime half; the palettes, fonts and mode tokens live in
 * `apps/web/src/styles.scss`.
 */
export function provideTheme(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideEnvironmentInitializer(() =>
      inject(MatIconRegistry).setDefaultFontSetClass(...iconFontSet),
    ),
  ]);
}
