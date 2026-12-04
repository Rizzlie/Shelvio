import { Component } from '@angular/core';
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
/** Where rights holders write about data or covers. A placeholder until the real one is chosen. */
const rightsContactEmail = 'contact@example.com';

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
  templateUrl: './about-page.html',
  styleUrl: './about-page.scss',
})
export class AboutPage {
  protected readonly rightsContactEmail = rightsContactEmail;
  protected readonly rightsContactHref = `mailto:${rightsContactEmail}`;
  protected readonly sources = metadataSources;
}
