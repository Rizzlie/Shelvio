import * as z from 'zod';
import { BookDetails } from './items/book';
import { CreditRole } from './items/credits';
import { ItemType } from './items/item-fields';
import { ExternalIds } from './items/items';
import { VinylDetails } from './items/vinyl';

/*
 * Metadata lookups (ticket 22, ADR-0004): the candidates the metadata sources offer for what the
 * person typed or scanned, which prefill a new item once.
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

/** A creator as the source credits it. Catalog matches it to a creator on save. */
export const CandidateCreator = z.object({
  /** As it reads: "Olga Tokarczuk", never "Tokarczuk, Olga". */
  name: z.string(),
  /** How it sorts ("Tokarczuk, Olga"), when the source says. */
  sortName: z.string().nullable(),
  role: CreditRole,
  /**
   * The creator's key at the candidate's source (an Open Library author key, a Discogs or
   * MusicBrainz artist ID), `null` when the source has none (BN, e-ISBN). The web app sends it
   * back with the credit; Catalog trusts it as a source ID only when the candidate read again
   * from its source still carries it.
   */
  sourceKey: z.string().nullable(),
});
export type CandidateCreator = z.infer<typeof CandidateCreator>;

/**
 * How much of the record a candidate carries: a search answers `summary` candidates, enough for
 * the list; `GET /lookups/candidates/{ref}` answers the `full` one that prefills the item.
 */
export const CandidateDetail = z.enum(['summary', 'full']);
export type CandidateDetail = z.infer<typeof CandidateDetail>;

const CandidateFields = z.object({
  ref: CandidateRef,
  source: LookupSource,
  detail: CandidateDetail,
  title: z.string(),
  /** In the source's order. */
  creators: z.array(CandidateCreator),
  /** The record's IDs at its source, grouped as on an item. */
  externalIds: ExternalIds,
});

/**
 * One record a metadata source offers, shaped like an item: common fields and the nested `book`
 * or `vinyl` fields. Fields from different sources are never merged into one candidate.
 */
export const Candidate = z.discriminatedUnion('itemType', [
  CandidateFields.extend({ itemType: z.literal('book'), book: BookDetails }),
  CandidateFields.extend({
    itemType: z.literal('vinyl'),
    vinyl: VinylDetails,
    /** The release's page on Discogs, which "Data provided by Discogs." links to. */
    discogsReleaseUrl: z.url().nullable(),
  }),
]);
export type Candidate = z.infer<typeof Candidate>;

/** The longest ISBN, EAN or UPC typed with spaces and hyphens, and the longest text search. */
export const LOOKUP_LIMITS = { code: 30, query: 200 } as const;

/**
 * `POST /api/lookups/search`: a code (ISBN, EAN, UPC), whose type the API decides from its
 * digits when `itemType` is left out (a scan), or a text search for one item type. A book code
 * that isn't a valid ISBN is refused with `lookup.invalidIsbn`.
 */
export const SearchCandidates = z.union([
  z.object({
    itemType: ItemType.optional(),
    code: z.string().trim().min(1).max(LOOKUP_LIMITS.code),
  }),
  z.object({ itemType: ItemType, query: z.string().trim().min(1).max(LOOKUP_LIMITS.query) }),
]);
export type SearchCandidatesRequest = z.input<typeof SearchCandidates>;
export type SearchCandidates = z.output<typeof SearchCandidates>;

/**
 * What a source answered: `hit` (candidates), `miss` (none), `failed` (an error or no answer) or
 * `skipped` (not asked: rate-limited or benched after failing, once the limiter of ticket 14 is
 * in).
 */
export const SourceStatus = z.enum(['hit', 'miss', 'failed', 'skipped']);
export type SourceStatus = z.infer<typeof SourceStatus>;

/** The answer to a search: summary candidates, and what each source asked said, in order. */
export const CandidateSearch = z.object({
  candidates: z.array(Candidate),
  sources: z.array(z.object({ source: LookupSource, status: SourceStatus })),
});
export type CandidateSearch = z.infer<typeof CandidateSearch>;

/** `GET /api/lookups/candidates/{ref}`. */
export const CandidateParams = z.object({ ref: CandidateRef });
export type CandidateParams = z.infer<typeof CandidateParams>;

/**
 * What a search came to, for the page: candidates `found`; `notFound` when there are none and some
 * source said `miss`; `unavailable` when there are none and no source said `miss`, so a failure
 * never reads as "not found".
 */
export function searchOutcome({
  candidates,
  sources,
}: CandidateSearch): 'found' | 'notFound' | 'unavailable' {
  if (candidates.length) return 'found';
  return sources.some(({ status }) => status === 'miss') ? 'notFound' : 'unavailable';
}

/**
 * The search for what the person typed in Szukaj: with Winyl, digits only (spaces allowed) is a
 * barcode; with Książka, digits only (hyphens and spaces allowed, a final X too) is an ISBN;
 * anything else is text.
 */
export function searchRequestFor(itemType: ItemType, typed: string): SearchCandidatesRequest {
  const trimmed = typed.trim();
  const isCode =
    itemType === 'vinyl' ? /^[\d\s]+$/.test(trimmed) : /^[\d\s-]+[\dXx]$/.test(trimmed);
  return isCode ? { itemType, code: trimmed } : { itemType, query: trimmed };
}
