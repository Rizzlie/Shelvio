import { creators, type Database, itemCredits, polishOrder } from '@shelvio/api/db';
import { ValidationFailed } from '@shelvio/api/errors';
import {
  CREATOR_SEARCH_LIMIT,
  type Creator,
  CREDIT_ROLES,
  type Credit,
  type CreditInput,
  type CreditRole,
  type ItemType,
  normaliseCreatorName,
} from '@shelvio/shared/contracts';
import { eq, inArray, like, sql } from 'drizzle-orm';
import { type CandidateCreatorIds, NOT_FROM_CANDIDATE } from './from-candidate';
import { creatorSearchText, fold } from './search-text';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/** A credit whose creator exists, in the printed order. */
export interface ResolvedCredit {
  readonly creatorId: string;
  readonly role: CreditRole;
  readonly name: string;
  readonly sortName: string | null;
}

const isExisting = (credit: CreditInput): credit is Extract<CreditInput, { creatorId: string }> =>
  'creatorId' in credit;

/**
 * Refuses, before anything is written, a role the item type doesn't credit
 * (`item.roleNotAllowed`) and a creator credited twice (`item.creatorCreditedTwice`). A new
 * creator can't repeat anyone: it doesn't exist yet.
 */
export function checkCredits(itemType: ItemType, credits: readonly CreditInput[]): void {
  const allowed: readonly CreditRole[] = CREDIT_ROLES[itemType];
  const refused = credits.findIndex(({ role }) => !allowed.includes(role));
  if (refused !== -1) {
    throw new ValidationFailed('item.roleNotAllowed', {
      field: 'credits',
      index: refused,
      role: credits[refused].role,
    });
  }
  const ids = credits.filter(isExisting).map(({ creatorId }) => creatorId);
  const twice = ids.find((id, index) => ids.indexOf(id) !== index);
  if (twice) {
    throw new ValidationFailed('item.creatorCreditedTwice', { field: 'credits', creatorId: twice });
  }
}

type CandidateCredit = Extract<CreditInput, { candidateCreator: unknown }>;

/**
 * The creator a candidate credits, matched (spec "Catalog: creators"): by its source ID when the
 * full candidate carries one, else by its exact name, ignoring case and diacritics, against a
 * creator's name or sort name (the oldest match wins). A name match whose ID from the same source
 * differs is someone else: a new creator is created. A name match lacking that ID gets it. No
 * match: a new creator, with the candidate's sort name and ID.
 */
async function matchCandidateCreator(
  tx: Transaction,
  { name, sortName, sourceKey }: CandidateCredit['candidateCreator'],
  { column, byKey }: CandidateCreatorIds,
): Promise<{ id: string; name: string; sortName: string | null }> {
  const sourceId = column && sourceKey !== null ? (byKey.get(sourceKey) ?? null) : null;
  const picked = { id: creators.id, name: creators.name, sortName: creators.sortName };

  if (column && sourceId !== null) {
    const [byId] = await tx.select(picked).from(creators).where(eq(creators[column], sourceId));
    if (byId) return byId;
  }

  const folded = fold(normaliseCreatorName(name));
  // The search column holds the folded name and sort name, one per line (`creatorSearchText`).
  const [byName] = await tx
    .select({ ...picked, ...(column && { sourceId: creators[column] }) })
    .from(creators)
    .where(
      sql`${folded} = ANY(string_to_array(${creators.searchText}, E'
'))`,
    )
    .orderBy(creators.createdAt, creators.id)
    .limit(1);
  const theirs = byName && 'sourceId' in byName ? (byName.sourceId ?? null) : null;
  if (byName && (sourceId === null || theirs === null || theirs === sourceId)) {
    if (column && sourceId !== null && theirs === null) {
      await tx
        .update(creators)
        .set({ [column]: sourceId })
        .where(eq(creators.id, byName.id));
    }
    return { id: byName.id, name: byName.name, sortName: byName.sortName };
  }

  const [created] = await tx
    .insert(creators)
    .values({
      name,
      sortName,
      searchText: creatorSearchText(name, sortName),
      ...(column && sourceId !== null && { [column]: sourceId }),
    })
    .returning(picked);
  return created;
}

/**
 * The credits with their creators, in order: existing ones read (an unknown id is
 * `common.invalid`), new ones ("Utwórz „…”") created, always, whatever creators share the name,
 * and a candidate's matched (`matchCandidateCreator`, with the trusted IDs of the candidate the
 * item is saved from). A credit resolving to a creator already credited is
 * `item.creatorCreditedTwice`, as when sent twice by id.
 */
export async function resolveCredits(
  tx: Transaction,
  credits: readonly CreditInput[],
  candidateIds: CandidateCreatorIds = NOT_FROM_CANDIDATE.creatorIds,
): Promise<ResolvedCredit[]> {
  const ids = credits.filter(isExisting).map(({ creatorId }) => creatorId);
  const existing = ids.length
    ? await tx
        .select({ id: creators.id, name: creators.name, sortName: creators.sortName })
        .from(creators)
        .where(inArray(creators.id, ids))
    : [];
  const byId = new Map(existing.map((creator) => [creator.id, creator]));

  /** One credit's creator. In turn, so two credits of one name never create two creators. */
  const creatorOf = async (credit: CreditInput) => {
    if (isExisting(credit)) {
      const creator = byId.get(credit.creatorId);
      if (!creator) throw new ValidationFailed('common.invalid', { field: 'credits' });
      return creator;
    }
    if ('candidateCreator' in credit) {
      return matchCandidateCreator(tx, credit.candidateCreator, candidateIds);
    }
    const { name, sortName } = credit.newCreator;
    const [created] = await tx
      .insert(creators)
      .values({ name, sortName, searchText: creatorSearchText(name, sortName) })
      .returning({ id: creators.id, name: creators.name, sortName: creators.sortName });
    return created;
  };

  const resolved: ResolvedCredit[] = [];
  for (const credit of credits) {
    const { id, name, sortName } = await creatorOf(credit);
    // A candidate creator may turn out to be one already credited: refused as when sent by ID.
    if (resolved.some(({ creatorId }) => creatorId === id)) {
      throw new ValidationFailed('item.creatorCreditedTwice', { field: 'credits', creatorId: id });
    }
    resolved.push({ creatorId: id, role: credit.role, name, sortName });
  }
  return resolved;
}

/** Replaces the item's credits with `credits`, numbered from 0 in their order. */
export async function writeCredits(
  tx: Transaction,
  itemId: string,
  credits: readonly ResolvedCredit[],
): Promise<void> {
  await tx.delete(itemCredits).where(eq(itemCredits.itemId, itemId));
  if (!credits.length) return;
  await tx
    .insert(itemCredits)
    .values(
      credits.map(({ creatorId, role }, position) => ({ itemId, creatorId, role, position })),
    );
}

/** The item's credits in the printed order. */
export async function loadCredits(db: Pick<Database, 'select'>, itemId: string): Promise<Credit[]> {
  const rows = await db
    .select({
      id: creators.id,
      name: creators.name,
      sortName: creators.sortName,
      role: itemCredits.role,
      position: itemCredits.position,
    })
    .from(itemCredits)
    .innerJoin(creators, eq(creators.id, itemCredits.creatorId))
    .where(eq(itemCredits.itemId, itemId))
    .orderBy(itemCredits.position);
  return rows.map(({ role, position, ...creator }) => ({ creator, role, position }));
}

/** `text` matched literally by `LIKE`: its wildcards and the escape character escaped. */
const literal = (text: string): string => text.replace(/[\\%_]/g, '\\$&');

/**
 * Creators whose name or sort name contains `query`, ignoring case and diacritics: those where
 * either starts with it first, then in Polish alphabetical order, at most
 * `CREATOR_SEARCH_LIMIT`.
 */
export async function searchCreators(
  db: Pick<Database, 'select'>,
  query: string,
): Promise<Creator[]> {
  const folded = literal(fold(normaliseCreatorName(query)));
  // The search column holds the name and the sort name on separate lines (`creatorSearchText`).
  const startsWith = sql`(${creators.searchText} LIKE ${`${folded}%`} OR ${creators.searchText} LIKE ${`%\n${folded}%`})`;
  return db
    .select({ id: creators.id, name: creators.name, sortName: creators.sortName })
    .from(creators)
    .where(like(creators.searchText, `%${folded}%`))
    .orderBy(sql`${startsWith} DESC`, polishOrder(creators.name), creators.id)
    .limit(CREATOR_SEARCH_LIMIT);
}
