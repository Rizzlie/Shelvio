import { eq } from 'drizzle-orm';
import { useTestDatabase } from '../../../testing/test-database';
import { collections } from '../collections';
import { users } from '../identity';
import { items } from './items';
import { shelves } from './shelves';
import { itemTags, tags } from './tags';

/** Postgres' SQLSTATE for a violation, as Drizzle reports it in `cause`. */
async function violation(write: Promise<unknown>): Promise<string | undefined> {
  try {
    await write;
  } catch (error) {
    return ((error as Error).cause as { code?: string } | undefined)?.code;
  }
  return undefined;
}

const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';

describe('the shelves and tags tables', () => {
  const database = useTestDatabase();

  let people = 0;
  /** A collection of a new person's, with one item in it. */
  async function collectionWithItem() {
    const name = `person-${++people}`;
    const [user] = await database.db
      .insert(users)
      .values({ googleSub: `sub-${name}`, email: `${name}@example.test`, name })
      .returning();
    const [collection] = await database.db
      .insert(collections)
      .values({ ownerUserId: user.id, name: 'Dom' })
      .returning();
    const [item] = await database.db
      .insert(items)
      .values({
        collectionId: collection.id,
        itemType: 'book',
        title: 'Solaris',
        ownershipStatus: 'owned',
        searchText: 'solaris',
        createdByUserId: user.id,
        updatedByUserId: user.id,
      })
      .returning();
    return { collection, item };
  }

  it.each([
    ['shelves', shelves],
    ['tags', tags],
  ] as const)(
    '%s: refuse a second name in a collection ignoring case, not in another',
    async (_, table) => {
      const home = await collectionWithItem();
      const other = await collectionWithItem();
      await database.db.insert(table).values({ collectionId: home.collection.id, name: 'Salon' });

      expect(
        await violation(
          database.db.insert(table).values({ collectionId: home.collection.id, name: 'SALON' }),
        ),
      ).toBe(UNIQUE_VIOLATION);
      await database.db.insert(table).values({ collectionId: other.collection.id, name: 'salon' });
    },
  );

  it.each([
    ['shelves', shelves],
    ['tags', tags],
  ] as const)(
    '%s: refuse names that are untrimmed, empty or over 50 characters',
    async (_, table) => {
      const { collection } = await collectionWithItem();

      for (const name of [' Salon', '', 'x'.repeat(51)]) {
        expect(
          await violation(database.db.insert(table).values({ collectionId: collection.id, name })),
        ).toBe(CHECK_VIOLATION);
      }
      await database.db.insert(table).values({ collectionId: collection.id, name: 'x'.repeat(50) });
    },
  );

  it('leave items without a shelf when their shelf is deleted, untouched otherwise', async () => {
    const { collection, item } = await collectionWithItem();
    const [shelf] = await database.db
      .insert(shelves)
      .values({ collectionId: collection.id, name: 'Salon' })
      .returning();
    await database.db.update(items).set({ shelfId: shelf.id }).where(eq(items.id, item.id));
    const [before] = await database.db.select().from(items).where(eq(items.id, item.id));

    await database.db.delete(shelves).where(eq(shelves.id, shelf.id));

    const [after] = await database.db.select().from(items).where(eq(items.id, item.id));
    expect(after).toEqual({ ...before, shelfId: null });
  });

  it("drop a tag's links when the tag or the item is deleted", async () => {
    const { collection, item } = await collectionWithItem();
    const [gift, favourite] = await database.db
      .insert(tags)
      .values([
        { collectionId: collection.id, name: 'prezent' },
        { collectionId: collection.id, name: 'ulubione' },
      ])
      .returning();
    await database.db.insert(itemTags).values([
      { itemId: item.id, tagId: gift.id },
      { itemId: item.id, tagId: favourite.id },
    ]);

    await database.db.delete(tags).where(eq(tags.id, gift.id));
    expect(await database.db.select().from(itemTags).where(eq(itemTags.itemId, item.id))).toEqual([
      { itemId: item.id, tagId: favourite.id },
    ]);

    await database.db.delete(items).where(eq(items.id, item.id));
    expect(await database.db.$count(itemTags, eq(itemTags.tagId, favourite.id))).toBe(0);
  });

  it('go with their collection when it is hard-deleted', async () => {
    const { collection } = await collectionWithItem();
    await database.db.insert(shelves).values({ collectionId: collection.id, name: 'Salon' });
    await database.db.insert(tags).values({ collectionId: collection.id, name: 'prezent' });

    await database.db.delete(collections).where(eq(collections.id, collection.id));

    expect(await database.db.$count(shelves, eq(shelves.collectionId, collection.id))).toBe(0);
    expect(await database.db.$count(tags, eq(tags.collectionId, collection.id))).toBe(0);
  });
});
