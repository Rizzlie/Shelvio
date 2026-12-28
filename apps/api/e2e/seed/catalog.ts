import { systemClock } from '@shelvio/api/clock';
import {
  Catalog,
  type CatalogDependencies,
  catalogImageReferences,
} from '@shelvio/api/catalog/domain';
import { Collections } from '@shelvio/api/collections/domain';
import { type Database, users } from '@shelvio/api/db';
import { type FileStorage, Media } from '@shelvio/api/media/domain';
import { CreateItem, type CreateItemRequest } from '@shelvio/shared/contracts';
import { eq } from 'drizzle-orm';
import { e2eAccounts } from '../accounts';

/** The seed writes no files; anything asking it to is a mistake. */
const NO_FILES: FileStorage = {
  put: () => Promise.reject(new Error('The seed stores no files')),
  delete: () => Promise.reject(new Error('The seed stores no files')),
  list: () => Promise.reject(new Error('The seed stores no files')),
};

/** The seed saves nothing from a candidate; anything asking for one is a mistake. */
const NO_LOOKUPS: CatalogDependencies['lookup'] = {
  getCandidate: () => Promise.reject(new Error('The seed reads no candidates')),
  findCover: () => Promise.reject(new Error('The seed reads no candidates')),
};

/** The items "Dom" starts with, none with an image; `shelf` and `tags` name the seeded ones. */
const DOM_ITEMS: readonly (CreateItemRequest & { shelf?: string; tags?: string[] })[] = [
  {
    itemType: 'book',
    title: 'Księgi Jakubowe',
    ownershipStatus: 'owned',
    book: { publisher: 'Wydawnictwo Literackie', year: 2014, isbn: '978-83-08-04918-1' },
    shelf: 'Salon',
    tags: ['ulubione'],
  },
  {
    itemType: 'book',
    title: 'Solaris',
    ownershipStatus: 'wanted',
    priority: 'high',
    book: { publisher: 'Wydawnictwo Literackie', year: 2012 },
    tags: ['prezent'],
  },
  {
    itemType: 'vinyl',
    title: 'Astigmatic',
    ownershipStatus: 'owned',
    vinyl: { label: 'Polskie Nagrania Muza', catalogueNumber: 'XL 0298', year: 1966 },
    shelf: 'Sypialnia',
  },
];

/**
 * `mvp-catalog`'s part: the collection "Dom", owned by `owner`, for read-only tests, with shelves
 * "Salon" and "Sypialnia", tags "prezent", "ulubione" and "do-sprzedania", and a few items without
 * images (an owned book, a wanted book with priority, a vinyl record). Tests that change data
 * create their own collection. Written through the domain operations, as the owner, so the rows
 * are what the app itself would write.
 */
export async function seedCatalog(tx: Database): Promise<void> {
  const [owner] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.googleSub, e2eAccounts.owner.sub));
  const actor = { userId: owner.id };
  const collections = new Collections({ db: tx, clock: systemClock });
  // The seed's items have no images, so Media never stores or reads a file here.
  const media = new Media({
    db: tx,
    storage: NO_FILES,
    clock: systemClock,
    imageReferences: catalogImageReferences,
    isCoverUrl: () => false,
    imageBaseUrl: 'https://seed.invalid',
  });
  const catalog = new Catalog({
    db: tx,
    collections,
    clock: systemClock,
    media,
    lookup: NO_LOOKUPS,
  });

  const dom = await collections.createCollection(actor, { name: 'Dom' });
  const shelves = new Map<string, string>();
  for (const name of ['Salon', 'Sypialnia']) {
    shelves.set(name, (await catalog.createShelf(actor, dom.id, { name })).id);
  }
  const tags = new Map<string, string>();
  for (const name of ['prezent', 'ulubione', 'do-sprzedania']) {
    tags.set(name, (await catalog.createTag(actor, dom.id, { name })).id);
  }
  for (const { shelf, tags: tagNames = [], ...item } of DOM_ITEMS) {
    await catalog.createItem(
      actor,
      dom.id,
      CreateItem.parse({
        ...item,
        shelfId: shelf ? shelves.get(shelf) : null,
        tagIds: tagNames.map((name) => tags.get(name)),
      }),
    );
  }
}
