import * as z from 'zod';

/*
 * Where a candidate comes from (ticket 22): its source and its record there, in one string the
 * web app passes back untouched.
 */

/** The metadata sources Shelvio asks: three for books, two for vinyl records. */
export const LookupSource = z.enum(['bn', 'eisbn', 'openlibrary', 'discogs', 'musicbrainz']);
export type LookupSource = z.infer<typeof LookupSource>;

/** `source:sourceId`, as one string: the candidate's record at its source. */
const REF_PATTERN = new RegExp(`^(${LookupSource.options.join('|')}):([A-Za-z0-9._-]{1,100})$`);

/**
 * A candidate's reference: opaque to the web app, `source:sourceId` to the API, which reads the
 * candidate again from it (`GET /lookups/candidates/{ref}`, `CreateItem.fromCandidate`).
 */
export const CandidateRef = z.string().regex(REF_PATTERN);
export type CandidateRef = z.infer<typeof CandidateRef>;

/** The reference of the record `sourceId` at `source`. */
export const candidateRef = (source: LookupSource, sourceId: string): CandidateRef =>
  `${source}:${sourceId}`;

/** The source and the record a reference names, or `null` when it isn't a reference. */
export function parseCandidateRef(ref: string): { source: LookupSource; sourceId: string } | null {
  const match = REF_PATTERN.exec(ref);
  return match ? { source: match[1] as LookupSource, sourceId: match[2] } : null;
}
