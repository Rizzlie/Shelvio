import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { useTestDatabase } from '../../testing/test-database';
import { items } from './catalog/items';
import { collections } from './collections';
import { users } from './identity';
import { images } from './images';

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

describe('the images table', () => {
  const database = useTestDatabase();

  let people = 0;
  async function person() {
    const name = `person-${++people}`;
    const [user] = await database.db
      .insert(users)
      .values({ googleSub: `sub-${name}`, email: `${name}@example.test`, name })
      .returning();
    return user;
  }

  async function photo(createdByUserId: string) {
    const [image] = await database.db
      .insert(images)
      .values({
        kind: 'photo',
        thumbKey: randomUUID(),
        thumbWidth: 480,
        thumbHeight: 360,
        largeKey: randomUUID(),
        largeWidth: 1200,
        largeHeight: 900,
        createdByUserId,
      })
      .returning();
    return image;
  }

  async function item(userId: string, photoImageId: string) {
    const [collection] = await database.db
      .insert(collections)
      .values({ ownerUserId: userId, name: 'Dom' })
      .returning();
    return database.db.insert(items).values({
      collectionId: collection.id,
      itemType: 'book',
      title: 'Solaris',
      ownershipStatus: 'owned',
      searchText: 'solaris',
      photoImageId,
      createdByUserId: userId,
      updatedByUserId: userId,
    });
  }

  it('lets a photo belong to one item only', async () => {
    const user = await person();
    const image = await photo(user.id);
    await item(user.id, image.id);

    expect(await violation(item(user.id, image.id))).toBe(UNIQUE_VIOLATION);
  });

  it('keeps an image when its uploader is deleted, without the uploader', async () => {
    const user = await person();
    const image = await photo(user.id);

    await database.db.delete(users).where(eq(users.id, user.id));

    const [kept] = await database.db.select().from(images).where(eq(images.id, image.id));
    expect(kept.createdByUserId).toBeNull();
  });
});
