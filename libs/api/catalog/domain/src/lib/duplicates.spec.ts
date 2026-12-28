import { randomUUID } from 'node:crypto';
import { FakeClock } from '@shelvio/api/clock/testing';
import { Collections } from '@shelvio/api/collections/domain';
import { users } from '@shelvio/api/db';
import { useTestDatabase } from '@shelvio/api/db/testing';
import type { Actor } from '@shelvio/api/identity/domain';
import { COVER_ORIGINS, FakeSource, Lookup } from '@shelvio/api/lookup/domain';
import { Media } from '@shelvio/api/media/domain';
import { InMemoryFileStorage } from '@shelvio/api/media/domain/testing';
import { CreateItem, type CreateItemRequest } from '@shelvio/shared/contracts';
import { Catalog } from './catalog';
import { catalogImageReferences } from './image-references';

type BookRequest = Extract<CreateItemRequest, { itemType: 'book' }>;
type VinylRequest = Extract<CreateItemRequest, { itemType: 'vinyl' }>;

const ISBN = '9788308049181';
const DISCOGS_RELEASE = 9183326;
const MUSICBRAINZ_RELEASE = '3b7a2c1e-5d4f-4e8a-9c6b-1f2e3d4c5b6a';
const BARCODE = '5907783420386';

const book = (overrides: Partial<BookRequest> = {}): BookRequest => ({
  itemType: 'book',
  title: 'Księgi Jakubowe',
  ownershipStatus: 'owned',
  book: { isbn: ISBN },
  ...overrides,
});

const record = (overrides: Partial<VinylRequest> = {}): VinylRequest => ({
  itemType: 'vinyl',
  title: 'Astigmatic',
  ownershipStatus: 'owned',
  vinyl: { barcode: BARCODE },
  ...overrides,
});

describe('Catalog: findDuplicates', () => {
  const database = useTestDatabase();
  const clock = new FakeClock('2026-12-28T10:00:00Z');
  let collections: Collections;
  let catalog: Catalog;

  beforeAll(() => {
    collections = new Collections({ db: database.db, clock });
    // No source knows anything: an item saved from a candidate keeps the reference's own ID.
    const empty = new FakeSource([]);
    catalog = new Catalog({
      db: database.db,
      collections,
      clock,
      media: new Media({
        db: database.db,
        storage: new InMemoryFileStorage(clock),
        clock,
        imageReferences: catalogImageReferences,
        isCoverUrl: () => false,
        imageBaseUrl: 'https://img.example.test',
      }),
      lookup: new Lookup({
        sources: {
          bn: empty,
          eisbn: empty,
          openlibrary: empty,
          discogs: empty,
          musicbrainz: empty,
        },
        clock,
        coverOrigins: COVER_ORIGINS,
        logger: { log: () => undefined },
      }),
    });
  });

  let people = 0;
  /** A person with a collection "Dom"; `add` puts an item in it, or in another collection. */
  async function owner() {
    const name = `duplicates-person-${++people}`;
    const [row] = await database.db
      .insert(users)
      .values({ googleSub: `sub-${name}`, email: `${name}@example.test`, name })
      .returning({ id: users.id });
    const actor: Actor = { userId: row.id };
    const dom = await collections.createCollection(actor, { name: 'Dom' });
    const add = (body: CreateItemRequest, collectionId = dom.id) =>
      catalog.createItem(actor, collectionId, CreateItem.parse(body));
    return { actor, dom, add };
  }

  it('finds a book by its ISBN-13, saying where it is', async () => {
    const { actor, dom, add } = await owner();
    const saved = await add(book());
    await add(book({ title: 'Bieguni', book: { isbn: '9788308039441' } }));

    expect(await catalog.findDuplicates(actor, { isbn13: ISBN })).toEqual([
      {
        itemId: saved.id,
        title: 'Księgi Jakubowe',
        collection: { id: dom.id, name: 'Dom' },
        ownershipStatus: 'owned',
      },
    ]);
  });

  it.each([
    ['Discogs', `discogs:${DISCOGS_RELEASE}`, { discogsReleaseId: DISCOGS_RELEASE }],
    [
      'MusicBrainz',
      `musicbrainz:${MUSICBRAINZ_RELEASE}`,
      { musicbrainzReleaseId: MUSICBRAINZ_RELEASE },
    ],
  ])('finds a record by its %s release', async (_source, fromCandidate, ids) => {
    const { actor, add } = await owner();
    const saved = await add(record({ fromCandidate }));
    await add(record());

    const found = await catalog.findDuplicates(actor, ids);

    expect(found.map(({ itemId }) => itemId)).toEqual([saved.id]);
  });

  it('finds an item matching any of the IDs given', async () => {
    const { actor, add } = await owner();
    const saved = await add(record({ fromCandidate: `discogs:${DISCOGS_RELEASE}` }));

    const found = await catalog.findDuplicates(actor, {
      discogsReleaseId: DISCOGS_RELEASE,
      musicbrainzReleaseId: MUSICBRAINZ_RELEASE,
    });

    expect(found.map(({ itemId }) => itemId)).toEqual([saved.id]);
  });

  it('never matches on a title or a barcode', async () => {
    const { actor, add } = await owner();
    await add(book({ book: {} }));
    await add(record());

    expect(await catalog.findDuplicates(actor, { isbn13: ISBN })).toEqual([]);
    expect(await catalog.findDuplicates(actor, { isbn13: BARCODE })).toEqual([]);
    expect(await catalog.findDuplicates(actor, { discogsReleaseId: DISCOGS_RELEASE })).toEqual([]);
  });

  it('finds nothing when no ID is given', async () => {
    const { actor, add } = await owner();
    await add(book());

    expect(await catalog.findDuplicates(actor, {})).toEqual([]);
  });

  it('lists owned items before wanted ones, across the collections', async () => {
    const { actor, add } = await owner();
    const office = await collections.createCollection(actor, { name: 'Biuro' });
    const wanted = await add(book({ ownershipStatus: 'wanted' }));
    const owned = await add(book(), office.id);

    const found = await catalog.findDuplicates(actor, { isbn13: ISBN });

    expect(
      found.map(({ itemId, ownershipStatus, collection }) => [
        itemId,
        ownershipStatus,
        collection.name,
      ]),
    ).toEqual([
      [owned.id, 'owned', 'Biuro'],
      [wanted.id, 'wanted', 'Dom'],
    ]);
  });

  it('leaves out deleted items and items of deleted collections', async () => {
    const { actor, add } = await owner();
    const attic = await collections.createCollection(actor, { name: 'Strych' });
    const deleted = await add(book());
    await add(book(), attic.id);
    expect(await catalog.findDuplicates(actor, { isbn13: ISBN })).toHaveLength(2);

    await catalog.deleteItem(actor, deleted.id);
    await collections.deleteCollection(actor, attic.id);

    expect(await catalog.findDuplicates(actor, { isbn13: ISBN })).toEqual([]);
  });

  it('leaves out the item being edited, but not its other copies', async () => {
    const { actor, add } = await owner();
    const edited = await add(book());
    const other = await add(book());

    const found = await catalog.findDuplicates(actor, { isbn13: ISBN }, edited.id);

    expect(found.map(({ itemId }) => itemId)).toEqual([other.id]);
    // An id that names nothing excludes nothing.
    expect(await catalog.findDuplicates(actor, { isbn13: ISBN }, randomUUID())).toHaveLength(2);
  });

  it("never finds another person's items, also for someone without a collection", async () => {
    const ala = await owner();
    const ola = await owner();
    await ala.add(book());

    expect(await catalog.findDuplicates(ola.actor, { isbn13: ISBN })).toEqual([]);
    await collections.deleteCollection(ola.actor, ola.dom.id);
    expect(await catalog.findDuplicates(ola.actor, { isbn13: ISBN })).toEqual([]);
  });
});
