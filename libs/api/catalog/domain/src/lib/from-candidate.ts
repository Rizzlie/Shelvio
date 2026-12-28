import { ValidationFailed } from '@shelvio/api/errors';
import type { Lookup } from '@shelvio/api/lookup/domain';
import {
  type Candidate,
  type ItemType,
  type LookupSource,
  parseCandidateRef,
} from '@shelvio/shared/contracts';
import { validate as isUuid } from 'uuid';

/*
 * Saving an item from a candidate (`CreateItem.fromCandidate`, ticket 22): only IDs come from the
 * candidate, never field values (ADR-0004).
 */

/** What Catalog asks Metadata Lookup: the full candidate behind a reference, and its cover. */
export type CandidateReader = Pick<Lookup, 'getCandidate' | 'findCover'>;

/** The external-ID columns of the details tables, as a create writes them. */
export interface SourceIdColumns {
  bnRecordId?: string | null;
  openlibraryEditionId?: string | null;
  openlibraryWorkId?: string | null;
  discogsReleaseId?: number | null;
  discogsMasterId?: number | null;
  musicbrainzReleaseId?: string | null;
  musicbrainzReleaseGroupId?: string | null;
}

/** A creator's source-ID column, by the source that names it. */
export type CreatorIdColumn = 'openlibraryAuthorKey' | 'discogsArtistId' | 'musicbrainzArtistId';

/** What a reference's source means to an item: its type, its own ID column, its creators' IDs. */
interface SourceRules {
  readonly itemType: ItemType;
  /** The ref's own ID column, or `null` for an ID that can't be one; `{}` when it has none. */
  readonly ownId: (sourceId: string) => SourceIdColumns | null;
  /** The extra IDs the full candidate gives. */
  readonly extraIds: (candidate: Candidate) => SourceIdColumns;
  /** Where its creators' IDs go, and how a `sourceKey` becomes one; none for BN and e-ISBN. */
  readonly creatorId?: {
    readonly column: CreatorIdColumn;
    readonly parse: (sourceKey: string) => string | number | null;
  };
}

const integerId = (id: string): number | null =>
  /^\d{1,9}$/.test(id) && Number(id) > 0 ? Number(id) : null;
const uuidId = (id: string): string | null => (isUuid(id) ? id : null);

const SOURCE_RULES: { readonly [Source in LookupSource]: SourceRules } = {
  bn: { itemType: 'book', ownId: (bnRecordId) => ({ bnRecordId }), extraIds: () => ({}) },
  eisbn: { itemType: 'book', ownId: () => ({}), extraIds: () => ({}) },
  openlibrary: {
    itemType: 'book',
    ownId: (openlibraryEditionId) => ({ openlibraryEditionId }),
    extraIds: ({ externalIds }) => ({ openlibraryWorkId: externalIds.openLibrary?.workId }),
    creatorId: { column: 'openlibraryAuthorKey', parse: (key) => key },
  },
  discogs: {
    itemType: 'vinyl',
    ownId: (id) => {
      const discogsReleaseId = integerId(id);
      return discogsReleaseId === null ? null : { discogsReleaseId };
    },
    extraIds: ({ externalIds }) => ({ discogsMasterId: externalIds.discogs?.masterId }),
    creatorId: { column: 'discogsArtistId', parse: integerId },
  },
  musicbrainz: {
    itemType: 'vinyl',
    ownId: (id) => {
      const musicbrainzReleaseId = uuidId(id);
      return musicbrainzReleaseId === null ? null : { musicbrainzReleaseId };
    },
    extraIds: ({ externalIds }) => ({
      musicbrainzReleaseGroupId: externalIds.musicBrainz?.releaseGroupId,
    }),
    creatorId: { column: 'musicbrainzArtistId', parse: uuidId },
  },
};

/** The trusted source IDs of a candidate's creators: where they go, by `sourceKey`. */
export interface CandidateCreatorIds {
  readonly column: CreatorIdColumn | null;
  /** The ID of each `sourceKey` the full candidate carries. */
  readonly byKey: ReadonlyMap<string, string | number>;
}

/** What saving from a candidate adds to an item: its source IDs and its creators' IDs. */
export interface FromCandidate {
  readonly sourceIds: SourceIdColumns;
  readonly creatorIds: CandidateCreatorIds;
}

/** Saving without a candidate: no IDs at all. */
export const NOT_FROM_CANDIDATE: FromCandidate = {
  sourceIds: {},
  creatorIds: { column: null, byKey: new Map() },
};

const invalid = () => new ValidationFailed('common.invalid', { field: 'fromCandidate' });

/**
 * What an item of `itemType` saved from `ref` stores: the ref's own ID column always (a ref of
 * another type's source, or whose ID can't be one, is `common.invalid`); the extra IDs and the
 * creators' IDs from the full candidate, read again from the source, best effort: when it can't be
 * read, the item is saved with the ref's own ID only.
 */
export async function fromCandidate(
  reader: Pick<CandidateReader, 'getCandidate'>,
  itemType: ItemType,
  ref: string | null,
): Promise<FromCandidate> {
  if (ref === null) return NOT_FROM_CANDIDATE;
  const parsed = parseCandidateRef(ref);
  if (!parsed) throw invalid();
  const rules = SOURCE_RULES[parsed.source];
  const ownId = rules.itemType === itemType ? rules.ownId(parsed.sourceId) : null;
  if (!ownId) throw invalid();

  const candidate = await reader.getCandidate(ref).catch(() => null);
  if (!candidate || candidate.itemType !== itemType) {
    return { sourceIds: ownId, creatorIds: NOT_FROM_CANDIDATE.creatorIds };
  }
  const { creatorId } = rules;
  const byKey = new Map(
    creatorId
      ? candidate.creators.flatMap(({ sourceKey }) => {
          const id = sourceKey === null ? null : creatorId.parse(sourceKey);
          return sourceKey !== null && id !== null ? [[sourceKey, id] as const] : [];
        })
      : [],
  );
  return {
    sourceIds: { ...rules.extraIds(candidate), ...ownId },
    creatorIds: { column: creatorId?.column ?? null, byKey },
  };
}
