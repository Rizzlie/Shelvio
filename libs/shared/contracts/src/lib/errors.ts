import * as z from 'zod';

/**
 * Every error code the API can return. The API sends codes and params, never text: the web app
 * translates by code (and the MCP adapter maps codes later). Add a code here before throwing it.
 */
export const ErrorCode = z.enum([
  // Generic codes, for errors no more specific code describes.
  'common.notFound',
  'common.forbidden',
  'common.conflict',
  'common.invalid',
  /** A failure the API did not expect; the details are only in the API's logs. */
  'common.unexpected',

  /** The request body, params or query don't match the route's contract; `params.issues` says where. */
  'request.invalid',
  /** A state-changing request without an `Origin` header equal to `APP_ORIGIN`. */
  'request.foreignOrigin',
  /** The request body is larger than the API accepts. */
  'request.tooLarge',
  /** The request was refused for another HTTP-level reason; `status` tells which. */
  'request.rejected',

  /** No valid session: the person must sign in. */
  'auth.unauthenticated',
  /** Sign-in refused: the email is neither on the allowlist nor invited. */
  'auth.inviteOnly',
  /** Sign-in refused: Google has not verified the account's email. */
  'auth.emailNotVerified',

  /** The ISBN typed for a book is neither a valid ISBN-10 nor a valid ISBN-13. */
  'item.invalidIsbn',
  /** A credit's role isn't one the item's type credits (a translator on a vinyl record). */
  'item.roleNotAllowed',
  /** The same creator is credited twice on one item. */
  'item.creatorCreditedTwice',
  /** A genre from another item type's list (a vinyl genre on a book). */
  'item.genreWrongType',
  /** "Mam to" on an item that is already owned. */
  'item.notWanted',
  /** "Przenieś" to the collection the item is already in. */
  'item.moveToSameCollection',
  /** A shelf or a tag from another collection than the item's. */
  'organisation.otherCollection',
  /** Another shelf in the collection has this name, whatever its case. */
  'shelf.nameTaken',
  /** Another tag in the collection has this name, whatever its case. */
  'tag.nameTaken',
  /** An uploaded file over `PHOTO_LIMITS.maxBytes`; `params.maxBytes` says how much is allowed. */
  'image.tooLarge',
  /** An uploaded file that isn't a JPEG, PNG or WebP image, whatever its name or declared type. */
  'image.unsupportedType',
  /** An image with more than `PHOTO_LIMITS.maxPixels` pixels. */
  'image.tooManyPixels',
  /** A photo that doesn't exist, wasn't uploaded by the actor, or already belongs to an item. */
  'image.notLinkable',
  /** A code searched as a book that is neither a valid ISBN-10 nor a valid ISBN-13. */
  'lookup.invalidIsbn',
  /** The person searched the metadata sources too often in the last minute. */
  'lookup.tooManySearches',
]);
export type ErrorCode = z.infer<typeof ErrorCode>;

/** Values a translation can interpolate. JSON-serialisable, never translated text. */
export type ErrorParams = Readonly<Record<string, unknown>>;

/** One place where a request failed its contract. */
export const ValidationIssue = z.object({
  /** Where the issue is, starting at the request part: `['body', 'title']`, `['params', 'id']`. */
  path: z.array(z.union([z.string(), z.number()])),
  /** Zod's issue code, such as `too_small` or `invalid_type`. */
  code: z.string(),
  /** Zod's issue details (`minimum`, `expected`, `format`, …), apart from its English message. */
  details: z.record(z.string(), z.unknown()),
});
export type ValidationIssue = z.infer<typeof ValidationIssue>;

/** The body of every API error response, served as `application/problem+json` (RFC 9457). */
export const Problem = z.object({
  type: z.literal('about:blank'),
  /** The HTTP reason phrase, such as `Not Found`. Not meant for people; translate `code`. */
  title: z.string(),
  status: z.number().int(),
  code: ErrorCode,
  params: z.record(z.string(), z.unknown()),
});
export type Problem = z.infer<typeof Problem>;

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';
