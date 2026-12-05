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

/**
 * The credits with their creators: existing ones read (an unknown id is `common.invalid`), new
 * ones ("Utwórz „…”") created, always, whatever creators share the name.
 */
export async function resolveCredits(
  tx: Transaction,
  credits: readonly CreditInput[],
): Promise<ResolvedCredit[]> {
  const ids = credits.filter(isExisting).map(({ creatorId }) => creatorId);
  const existing = ids.length
    ? await tx
        .select({ id: creators.id, name: creators.name, sortName: creators.sortName })
        .from(creators)
        .where(inArray(creators.id, ids))
    : [];
  const byId = new Map(existing.map((creator) => [creator.id, creator]));

  return Promise.all(
    credits.map(async (credit): Promise<ResolvedCredit> => {
      if (isExisting(credit)) {
        const creator = byId.get(credit.creatorId);
        if (!creator) throw new ValidationFailed('common.invalid', { field: 'credits' });
        return { creatorId: creator.id, role: credit.role, ...creator };
      }
      const { name, sortName } = credit.newCreator;
      const [created] = await tx
        .insert(creators)
        .values({ name, sortName, searchText: creatorSearchText(name, sortName) })
        .returning({ id: creators.id });
      return { creatorId: created.id, role: credit.role, name, sortName };
    }),
  );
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
