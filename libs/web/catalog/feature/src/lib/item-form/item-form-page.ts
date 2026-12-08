import { afterNextRender, ElementRef, inject, Injector, type Provider } from '@angular/core';
import {
  MAT_FORM_FIELD_DEFAULT_OPTIONS,
  type MatFormFieldDefaultOptions,
} from '@angular/material/form-field';

/*
 * What every page around the item form ("Dodaj pozycję", "Edytuj pozycję") shares besides
 * `ItemFormFields` and `SaveBar`. Their styles share `_item-form-page.scss`.
 */

/** The item form's fields: outlined, with their labels above them (UI mockup 13/14). */
export const ITEM_FORM_FIELD_DEFAULTS: Provider = {
  provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
  useValue: {
    appearance: 'outline',
    subscriptSizing: 'dynamic',
  } satisfies MatFormFieldDefaultOptions,
};

/**
 * Returns a function that scrolls to the page's first field with an error, once the errors are
 * drawn, and focuses it: what "Zapisz" does with an invalid form. Call in the page's injection
 * context.
 */
export function injectScrollToFirstError(): () => void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const injector = inject(Injector);
  return () =>
    afterNextRender(
      () => {
        const field = host.querySelector('.mat-form-field-invalid, .field-invalid');
        field?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        field?.querySelector<HTMLElement>('input, textarea')?.focus({ preventScroll: true });
      },
      { injector },
    );
}
