import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';

/** A metadata source credited on the page: its site, and its name and note (keys in the `about` scope). */
interface MetadataSource {
  readonly href: string;
  readonly name: string;
  readonly note: string;
}

/**
 * The sources ADR-0004 requires the page to credit, books first, then records. Discogs is not
 * here: it gets its own non-affiliation notice instead.
 */
const metadataSources: readonly MetadataSource[] = [
  {
    href: 'https://data.bn.org.pl',
    name: marker('sources.bn.name', undefined, 'about'),
    note: marker('sources.bn.note', undefined, 'about'),
  },
  {
    href: 'https://e-isbn.pl',
    name: marker('sources.eIsbn.name', undefined, 'about'),
    note: marker('sources.eIsbn.note', undefined, 'about'),
  },
  {
    href: 'https://openlibrary.org',
    name: marker('sources.openLibrary.name', undefined, 'about'),
    note: marker('sources.openLibrary.note', undefined, 'about'),
  },
  {
    href: 'https://musicbrainz.org',
    name: marker('sources.musicBrainz.name', undefined, 'about'),
    note: marker('sources.musicBrainz.note', undefined, 'about'),
  },
  {
    href: 'https://coverartarchive.org',
    name: marker('sources.coverArtArchive.name', undefined, 'about'),
    note: marker('sources.coverArtArchive.note', undefined, 'about'),
  },
];

/**
 * "O aplikacji": what Shelvio is, credits to the metadata sources, the Discogs non-affiliation
 * notice (kept in English, as Discogs words it) and the rights holders' contact (ADR-0004). It is
 * public, so it sits outside the signed-in shell and links back to `/`, which is the sign-in
 * screen for a signed-out person.
 */
@Component({
  imports: [RouterLink, TranslocoDirective],
  selector: 'app-about-page',
  template: `
    <main *transloco="let t; prefix: 'about'">
      <h1>{{ t('page.title') }}</h1>
      <p>{{ t('page.intro') }}</p>

      <section>
        <h2>{{ t('sourcesSection.title') }}</h2>
        <p>{{ t('sourcesSection.intro') }}</p>
        <ul>
          @for (source of sources; track source.href) {
            <li>
              <a [href]="source.href">{{ t(source.name) }}</a>
              <span>{{ t(source.note) }}</span>
            </li>
          }
        </ul>
      </section>

      <section>
        <h2>
          <a href="https://www.discogs.com">{{ t('discogsSection.title') }}</a>
        </h2>
        <p lang="en">{{ t('discogsSection.notice') }}</p>
      </section>

      <section>
        <h2>{{ t('contactSection.title') }}</h2>
        <p>
          {{ t('contactSection.text') }}
          <a [href]="rightsContactHref()">{{ rightsContactEmail() }}</a>
        </p>
      </section>

      <a class="back" routerLink="/">{{ t('page.back') }}</a>
    </main>
  `,
  styles: `
    :host {
      display: flex;
      justify-content: center;
      min-height: 100dvh;
      padding: 24px 16px;
      box-sizing: border-box;
    }

    main {
      display: flex;
      flex-direction: column;
      gap: 24px;
      width: 100%;
      max-width: 40rem;
      height: fit-content;
      padding: 40px 32px;
      box-sizing: border-box;
      background: var(--mat-sys-surface);
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--mat-sys-corner-large);
    }

    section {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding-top: 24px;
      border-top: 1px solid var(--mat-sys-outline-variant);
    }

    h1,
    h2,
    p,
    ul {
      margin: 0;
    }

    h1 {
      font: var(--mat-sys-headline-large);
      color: var(--mat-sys-on-surface);
    }

    h2 {
      font: var(--mat-sys-title-large);
      color: var(--mat-sys-on-surface);
    }

    p,
    li span {
      font: var(--mat-sys-body-large);
      color: var(--mat-sys-on-surface-variant);
    }

    ul {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    a {
      color: var(--mat-sys-primary);
      font-weight: 600;
    }

    li a {
      font: var(--mat-sys-title-medium);
    }

    h2 a {
      font-weight: inherit;
    }

    .back {
      align-self: flex-start;
      font: var(--mat-sys-label-large);
    }

    @media (max-width: 767.98px) {
      main {
        padding: 24px 20px;
      }
    }
  `,
})
export class AboutPage {
  /** Where rights holders write, from the route's `data` (see `aboutRoutes`). */
  readonly rightsContactEmail = input.required<string>();

  protected readonly rightsContactHref = computed(() => `mailto:${this.rightsContactEmail()}`);
  protected readonly sources = metadataSources;
}
