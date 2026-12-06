import {
  afterNextRender,
  Component,
  computed,
  type ElementRef,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { form, FormField, submit, validate } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatError, MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoDirective } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { OrganisationName } from '@shelvio/shared/contracts';
import { problemOf } from '@shelvio/web/shared/i18n';

/** What can be wrong with a typed name: the contract's Zod issue codes, and a taken name. */
const NAME_ERRORS = {
  too_small: 'required',
  too_big: 'tooLong',
} as const satisfies Record<string, string>;

/** The message for each error but `nameTaken`, whose message the kind gives: full keys. */
const NAME_ERROR_KEYS = {
  required: `collections.${marker('name.required', undefined, 'collections')}`,
  tooLong: `collections.${marker('settings.organisation.tooLong', undefined, 'collections')}`,
} as const;

type NameError = keyof typeof NAME_ERROR_KEYS | 'nameTaken';

/**
 * A shelf's or a tag's name, typed in place: "Zapisz" sends it through `save`, "Anuluj" or
 * Escape gives up. The name follows the API's `OrganisationName` contract (trimmed, 1–50
 * characters); a name the API says is taken shows under the field. Emits `closed` once saved or
 * given up.
 */
@Component({
  imports: [FormField, MatButton, MatError, MatFormField, MatInput, MatLabel, TranslocoDirective],
  selector: 'app-organisation-name-form',
  templateUrl: './organisation-name-form.html',
  styleUrl: './organisation-name-form.scss',
})
export class OrganisationNameForm {
  /** The name to start from: empty for a new entry, the current one for a rename. */
  readonly name = input('');
  /** The field's label, a translation key. */
  readonly label = input.required<string>();
  /** The message for a taken name, a translation key. */
  readonly nameTakenKey = input.required<string>();
  /** Sends the trimmed name to the API. */
  readonly save = input.required<(name: string) => Promise<unknown>>();
  readonly closed = output<void>();

  protected readonly nameForm = form(
    linkedSignal(() => ({ name: this.name() })),
    (path) =>
      validate(path.name, ({ value }) => {
        const [issue] = OrganisationName.safeParse(value()).error?.issues ?? [];
        return issue && { kind: NAME_ERRORS[issue.code as keyof typeof NAME_ERRORS] ?? 'required' };
      }),
  );

  protected readonly errorKey = computed(() => {
    const kind = this.nameForm.name().errors()[0]?.kind as NameError | undefined;
    return kind === 'nameTaken' ? this.nameTakenKey() : kind && NAME_ERROR_KEYS[kind];
  });

  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  constructor() {
    afterNextRender(() => this.field().nativeElement.focus());
  }

  protected send(event: Event): void {
    event.preventDefault();
    submit(this.nameForm, async () => {
      try {
        await this.save()(OrganisationName.parse(this.nameForm.name().value()));
      } catch (error) {
        if (problemOf(error)?.code.endsWith('.nameTaken')) {
          return { kind: 'nameTaken', fieldTree: this.nameForm.name };
        }
        throw error;
      }
      this.closed.emit();
      return undefined;
    });
  }
}
