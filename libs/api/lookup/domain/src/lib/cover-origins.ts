import type { LookupSource } from '@shelvio/shared/contracts';

/**
 * An origin covers may be fetched from: `https://covers.openlibrary.org`, or every host under a
 * domain with `https://*.archive.org`.
 */
export type OriginPattern = string;

/**
 * Per source, where its covers may come from, redirects included; a source without any never
 * gives a cover.
 */
export type CoverOrigins = { readonly [Source in LookupSource]: readonly OriginPattern[] };

/** archive.org, and the storage hosts it redirects a download to (`ia800100.us`, `dn711103.ca`). */
const INTERNET_ARCHIVE = ['https://archive.org', 'https://*.archive.org'] as const;

/**
 * The live sources' cover origins (ADR-0004). BN has no covers. Discogs' pictures may never be
 * stored, so it has none here either: vinyl covers are the Cover Art Archive's, which goes with
 * MusicBrainz.
 */
export const COVER_ORIGINS: CoverOrigins = {
  bn: [],
  eisbn: ['https://e-isbn.pl'],
  openlibrary: ['https://covers.openlibrary.org', ...INTERNET_ARCHIVE],
  discogs: [],
  musicbrainz: ['https://coverartarchive.org', ...INTERNET_ARCHIVE],
};

function matches(pattern: OriginPattern, origin: string): boolean {
  const [scheme, domain] = pattern.split('://*');
  return domain === undefined
    ? origin === pattern
    : origin.startsWith(`${scheme}://`) && origin.endsWith(domain);
}

/** Whether `url` is at one of `origins`: same scheme, host and port. */
export function isAtOrigin(origins: readonly OriginPattern[], url: string): boolean {
  if (!URL.canParse(url)) return false;
  const { origin } = new URL(url);
  return origins.some((pattern) => matches(pattern, origin));
}
