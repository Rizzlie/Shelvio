import { randomUUID } from 'node:crypto';
import { FakeClock } from '@shelvio/api/clock/testing';
import { Collections } from '@shelvio/api/collections/domain';
import { genres, items, itemTags, users } from '@shelvio/api/db';
import { useTestDatabase } from '@shelvio/api/db/testing';
import { Conflict, NotFound, ValidationFailed } from '@shelvio/api/errors';
import type { Actor } from '@shelvio/api/identity/domain';
import { COVER_ORIGINS, fakeSources, Lookup } from '@shelvio/api/lookup/domain';
import { Media } from '@shelvio/api/media/domain';
import { InMemoryFileStorage } from '@shelvio/api/media/domain/testing';
import {
  CreateItem,
  type CreateItemRequest,
  CreditInput,
  Item,
  MarkOwned,
  type MarkOwnedRequest,
  MoveItem,
  Picture,
  UpdateItem,
  type UpdateItemRequest,
  type UploadedPhoto,
} from '@shelvio/shared/contracts';
import { and, eq } from 'drizzle-orm';
import sharp from 'sharp';
import type * as z from 'zod';
import { Catalog } from './catalog';
import { catalogImageReferences } from './image-references';

/** One credit as a request body carries it. */
type CreditRequest = z.input<typeof CreditInput>;

describe('Catalog: items', () => {
  const database = useTestDatabase();
  const clock = new FakeClock('2026-12-04T10:00:00Z');
  let collections: Collections;
  let catalog: Catalog;
  let media: Media;

  beforeAll(() => {
    collections = new Collections({ db: database.db, clock });
    media = new Media({
      db: database.db,
      storage: new InMemoryFileStorage(clock),
      clock,
      imageReferences: catalogImageReferences,
      isCoverUrl: () => false,
      imageBaseUrl: 'https://img.example.test',
    });
    catalog = new Catalog({
      db: database.db,
      collections,
      clock,
      media,
      lookup: new Lookup({
        sources: fakeSources(),
        clock,
        coverOrigins: COVER_ORIGINS,
        logger: { log: () => undefined },
      }),
    });
  });

  let people = 0;
  /** A person with an account; Identity owns users, so the test writes the row itself. */
  async function person(): Promise<Actor> {
    const name = `person-${++people}`;
    const [row] = await database.db
      .insert(users)
      .values({ googleSub: `sub-${name}`, email: `${name}@example.test`, name })
      .returning({ id: users.id });
    return { userId: row.id };
  }

  /** A person with one collection of their own. */
  async function owner(collectionName = 'Dom') {
    const actor = await person();
    const collection = await collections.createCollection(actor, { name: collectionName });
    return { actor, collection };
  }

  /** Creates an item from a request body, parsed by the contract as the API would. */
  const create = (actor: Actor, collectionId: string, body: CreateItemRequest) =>
    catalog.createItem(actor, collectionId, CreateItem.parse(body));

  /** Edits an item with a request body, parsed by the contract as the API would. */
  const update = (actor: Actor, id: string, body: UpdateItemRequest) =>
    catalog.updateItem(actor, id, UpdateItem.parse(body));

  /** "Mam to" with a request body, parsed by the contract as the API would. */
  const markOwned = (actor: Actor, id: string, body: MarkOwnedRequest = {}) =>
    catalog.markOwned(actor, id, MarkOwned.parse(body));

  /** "Przenieś" to a collection, parsed by the contract as the API would. */
  const move = (actor: Actor, id: string, collectionId: string) =>
    catalog.moveItem(actor, id, MoveItem.parse({ collectionId }));

  /** The item's row as stored, with what no response shows. */
  const storedRow = async (id: string) =>
    (await database.db.select().from(items).where(eq(items.id, id)))[0];

  const minimalBook: CreateItemRequest = {
    itemType: 'book',
    title: 'Solaris',
    ownershipStatus: 'owned',
    book: {},
  };

  describe('createItem', () => {
    it('adds a book with every field and reads it back', async () => {
      const { actor, collection } = await owner();

      const created = await create(actor, collection.id, {
        itemType: 'book',
        title: '  Ostatnie życzenie ',
        ownershipStatus: 'owned',
        rating: 5,
        consumed: true,
        purchasePrice: { amountMinor: 3990, currency: 'PLN' },
        purchaseDate: '2021-11-20',
        notes: 'Pierwszy tom.',
        book: {
          subtitle: 'Wiedźmin',
          publisher: 'superNOWA',
          year: 1993,
          language: 'pl',
          pageCount: 286,
          series: 'Wiedźmin',
          volumeNumber: '1',
          binding: 'paperback',
          isbn: '978-83-7054-153-8',
        },
      });

      const expected: Item = {
        id: expect.any(String),
        itemType: 'book',
        title: 'Ostatnie życzenie',
        ownershipStatus: 'owned',
        priority: null,
        rating: 5,
        consumed: true,
        purchase: { price: { amountMinor: 3990, currency: 'PLN' }, date: '2021-11-20' },
        notes: 'Pierwszy tom.',
        credits: [],
        genres: [],
        shelf: null,
        tags: [],
        cover: null,
        photo: null,
        collection: { id: collection.id, name: 'Dom', role: 'owner' },
        externalIds: {},
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
        book: {
          subtitle: 'Wiedźmin',
          publisher: 'superNOWA',
          year: 1993,
          language: 'pl',
          pageCount: 286,
          series: 'Wiedźmin',
          volumeNumber: '1',
          binding: 'paperback',
          isbn13: '9788370541538',
        },
      };
      expect(created).toEqual(expected);
      expect(Item.parse(created)).toEqual(created);
      expect(await catalog.getItem(actor, created.id)).toEqual(created);
    });

    it('adds a vinyl record with its details row', async () => {
      const { actor, collection } = await owner('Winyle');

      const created = await create(actor, collection.id, {
        itemType: 'vinyl',
        title: 'Astigmatic',
        ownershipStatus: 'owned',
        vinyl: {
          label: 'Polskie Nagrania Muza',
          catalogueNumber: 'XL 0298',
          country: 'PL',
          year: 1966,
          originalYear: 1966,
          discCount: 1,
          size: '12',
          speed: '33',
          releaseKind: 'album',
          reissue: false,
          formatNotes: 'mono',
          barcode: '5907783420386',
        },
      });

      expect(created).toMatchObject({
        itemType: 'vinyl',
        title: 'Astigmatic',
        vinyl: {
          label: 'Polskie Nagrania Muza',
          catalogueNumber: 'XL 0298',
          country: 'PL',
          year: 1966,
          originalYear: 1966,
          discCount: 1,
          size: '12',
          speed: '33',
          releaseKind: 'album',
          reissue: false,
          formatNotes: 'mono',
          barcode: '5907783420386',
        },
      });
      expect(created).not.toHaveProperty('book');
      expect(await catalog.getItem(actor, created.id)).toEqual(created);
    });

    it('needs only the type, the title and the ownership status', async () => {
      const { actor, collection } = await owner();

      const created = await create(actor, collection.id, {
        itemType: 'vinyl',
        title: 'Discovery',
        ownershipStatus: 'wanted',
        priority: 'high',
        vinyl: {},
      });

      expect(created).toMatchObject({
        title: 'Discovery',
        ownershipStatus: 'wanted',
        priority: 'high',
        rating: null,
        consumed: false,
        notes: null,
        purchase: { price: null, date: null },
        vinyl: { label: null, barcode: null, reissue: false, size: null },
      });
    });

    it.each([
      ['an empty title', { ...minimalBook, title: '  ' }],
      ['a title over 500 characters', { ...minimalBook, title: 'x'.repeat(501) }],
      ['no ownership status', { ...minimalBook, ownershipStatus: undefined }],
      ['a rating of 6', { ...minimalBook, rating: 6 }],
      ['notes over 5000 characters', { ...minimalBook, notes: 'x'.repeat(5001) }],
      ['a barcode with letters', { ...minimalBook, itemType: 'vinyl', vinyl: { barcode: '12AB' } }],
    ])('is refused by the contract for %s', (_case, body) => {
      expect(CreateItem.safeParse(body).success).toBe(false);
    });

    it.each([
      ['an ISBN-10', '83-7054-153-4', '9788370541538'],
      ['an ISBN-13 with spaces', '978 83 7054 153 8', '9788370541538'],
    ])('stores %s as ISBN-13', async (_case, isbn, isbn13) => {
      const { actor, collection } = await owner();

      const created = await create(actor, collection.id, { ...minimalBook, book: { isbn } });

      expect(created).toMatchObject({ book: { isbn13 } });
    });

    it('refuses an ISBN with a wrong check digit and saves nothing', async () => {
      const { actor, collection } = await owner();

      await expect(
        create(actor, collection.id, { ...minimalBook, book: { isbn: '9788370541532' } }),
      ).rejects.toEqual(new ValidationFailed('item.invalidIsbn', { field: 'isbn' }));
      expect((await catalog.listCollectionItems(actor, collection.id)).items).toEqual([]);
    });

    it("is NotFound in someone else's collection and in a deleted one", async () => {
      const { collection: theirs } = await owner();
      const { actor, collection: mine } = await owner();
      await collections.deleteCollection(actor, mine.id);

      for (const id of [theirs.id, mine.id]) {
        await expect(create(actor, id, minimalBook)).rejects.toEqual(
          new NotFound('common.notFound'),
        );
      }
    });

    it('never returns who added the item', async () => {
      const { actor, collection } = await owner();

      const created = await create(actor, collection.id, minimalBook);

      expect(JSON.stringify(created)).not.toMatch(/ByUserId/);
      expect(JSON.stringify(created)).not.toContain(actor.userId);
    });
  });

  describe('getItem', () => {
    it('shows purchase details to the Owner whatever the ownership status', async () => {
      const { actor, collection } = await owner();

      const wanted = await create(actor, collection.id, {
        ...minimalBook,
        ownershipStatus: 'wanted',
        priority: 'low',
        purchasePrice: { amountMinor: 6990, currency: 'PLN' },
        purchaseDate: '2022-05-14',
      });

      expect(await catalog.getItem(actor, wanted.id)).toMatchObject({
        ownershipStatus: 'wanted',
        priority: 'low',
        purchase: { price: { amountMinor: 6990, currency: 'PLN' }, date: '2022-05-14' },
      });
    });

    it("is NotFound for someone else, after the collection's deletion and for unknown ids", async () => {
      const { actor, collection } = await owner();
      const item = await create(actor, collection.id, minimalBook);
      const stranger = await person();

      await expect(catalog.getItem(stranger, item.id)).rejects.toEqual(
        new NotFound('common.notFound'),
      );
      for (const id of ['01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e5f', 'nie-uuid']) {
        await expect(catalog.getItem(actor, id)).rejects.toEqual(new NotFound('common.notFound'));
      }
      await collections.deleteCollection(actor, collection.id);
      await expect(catalog.getItem(actor, item.id)).rejects.toEqual(
        new NotFound('common.notFound'),
      );
    });
  });

  describe('updateItem', () => {
    it('replaces every editable field, leaving out none', async () => {
      const { actor, collection } = await owner();
      const created = await create(actor, collection.id, {
        ...minimalBook,
        rating: 4,
        notes: 'Do oddania.',
        book: { publisher: 'Iskry', year: 1961, isbn: '83-7054-153-4' },
      });

      const updated = await update(actor, created.id, {
        itemType: 'book',
        title: 'Solaris (wydanie II)',
        ownershipStatus: 'wanted',
        priority: 'medium',
        book: { publisher: 'Wydawnictwo Literackie', series: 'Dzieła' },
      });

      expect(updated).toMatchObject({
        id: created.id,
        title: 'Solaris (wydanie II)',
        ownershipStatus: 'wanted',
        priority: 'medium',
        rating: null,
        notes: null,
        createdAt: created.createdAt,
        book: { publisher: 'Wydawnictwo Literackie', series: 'Dzieła', year: null, isbn13: null },
      });
      expect(await catalog.getItem(actor, created.id)).toEqual(updated);
    });

    it('changes a vinyl record’s details row', async () => {
      const { actor, collection } = await owner();
      const created = await create(actor, collection.id, {
        itemType: 'vinyl',
        title: 'Astigmatic',
        ownershipStatus: 'owned',
        vinyl: { label: 'Muza', size: '12' },
      });

      const updated = await update(actor, created.id, {
        itemType: 'vinyl',
        title: 'Astigmatic',
        ownershipStatus: 'owned',
        vinyl: { label: 'Polskie Nagrania Muza', size: '10', reissue: true },
      });

      expect(updated).toMatchObject({
        vinyl: { label: 'Polskie Nagrania Muza', size: '10', reissue: true },
      });
    });

    it('bumps updated_at and updated_by_user_id and refreshes search_text', async () => {
      const { actor, collection } = await owner();
      const created = await create(actor, collection.id, minimalBook);

      const updated = await update(actor, created.id, {
        ...minimalBook,
        title: 'Niezwyciężony',
        book: { publisher: 'Łódź' },
      });

      expect(Date.parse(updated.updatedAt)).toBeGreaterThan(Date.parse(created.updatedAt));
      const row = await storedRow(created.id);
      expect(row.updatedByUserId).toBe(actor.userId);
      expect(row.searchText).toBe('niezwyciezony lodz');
    });

    it('keeps the type: a different one is refused and nothing changes', async () => {
      const { actor, collection } = await owner();
      const created = await create(actor, collection.id, minimalBook);

      await expect(
        update(actor, created.id, {
          itemType: 'vinyl',
          title: 'Teraz winyl',
          ownershipStatus: 'owned',
          vinyl: {},
        }),
      ).rejects.toEqual(new ValidationFailed('common.invalid', { field: 'itemType' }));
      expect(await catalog.getItem(actor, created.id)).toEqual(created);
    });

    it('refuses an invalid ISBN and changes nothing', async () => {
      const { actor, collection } = await owner();
      const created = await create(actor, collection.id, minimalBook);

      await expect(
        update(actor, created.id, { ...minimalBook, title: 'Nowy', book: { isbn: '123' } }),
      ).rejects.toEqual(new ValidationFailed('item.invalidIsbn', { field: 'isbn' }));
      expect(await catalog.getItem(actor, created.id)).toEqual(created);
    });

    it("is NotFound for someone else's item, a deleted one and an unknown id", async () => {
      const { actor, collection } = await owner();
      const item = await create(actor, collection.id, minimalBook);
      const deleted = await create(actor, collection.id, minimalBook);
      await catalog.deleteItem(actor, deleted.id);

      await expect(update(await person(), item.id, minimalBook)).rejects.toEqual(
        new NotFound('common.notFound'),
      );
      for (const id of [deleted.id, '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e5f', 'nie-uuid']) {
        await expect(update(actor, id, minimalBook)).rejects.toEqual(
          new NotFound('common.notFound'),
        );
      }
      expect(await catalog.getItem(actor, item.id)).toEqual(item);
    });
  });

  describe('deleteItem', () => {
    it('hides the item from every operation and records who deleted it and when', async () => {
      const { actor, collection } = await owner();
      const kept = await create(actor, collection.id, { ...minimalBook, title: 'Zostaje' });
      const item = await create(actor, collection.id, minimalBook);

      await catalog.deleteItem(actor, item.id);

      await expect(catalog.getItem(actor, item.id)).rejects.toEqual(
        new NotFound('common.notFound'),
      );
      await expect(catalog.deleteItem(actor, item.id)).rejects.toEqual(
        new NotFound('common.notFound'),
      );
      expect((await catalog.listCollectionItems(actor, collection.id)).items).toEqual([
        {
          id: kept.id,
          itemType: 'book',
          title: 'Zostaje',
          firstCreator: null,
          cover: null,
          photo: null,
        },
      ]);
      expect(await storedRow(item.id)).toMatchObject({
        deletedAt: clock.now(),
        deletedByUserId: actor.userId,
      });
    });

    it("is NotFound for someone else's item and leaves it alone", async () => {
      const { actor, collection } = await owner();
      const item = await create(actor, collection.id, minimalBook);

      await expect(catalog.deleteItem(await person(), item.id)).rejects.toEqual(
        new NotFound('common.notFound'),
      );
      expect(await catalog.getItem(actor, item.id)).toEqual(item);
    });
  });

  describe('markOwned', () => {
    const wantedBook: CreateItemRequest = {
      ...minimalBook,
      ownershipStatus: 'wanted',
      priority: 'high',
    };

    it('makes a wanted item owned with the given price and date, keeping the priority', async () => {
      const { actor, collection } = await owner();
      const wanted = await create(actor, collection.id, wantedBook);

      const owned = await markOwned(actor, wanted.id, {
        purchasePrice: { amountMinor: 4590, currency: 'PLN' },
        purchaseDate: '2026-12-06',
      });

      expect(owned).toMatchObject({
        ownershipStatus: 'owned',
        priority: 'high',
        purchase: { price: { amountMinor: 4590, currency: 'PLN' }, date: '2026-12-06' },
      });
      expect(await catalog.getItem(actor, wanted.id)).toEqual(owned);
    });

    it('makes it owned without purchase details, clearing the kept ones', async () => {
      const { actor, collection } = await owner();
      const wanted = await create(actor, collection.id, {
        ...wantedBook,
        purchasePrice: { amountMinor: 1200, currency: 'PLN' },
        purchaseDate: '2025-01-01',
      });

      const owned = await markOwned(actor, wanted.id);

      expect(owned).toMatchObject({
        ownershipStatus: 'owned',
        priority: 'high',
        purchase: { price: null, date: null },
      });
    });

    it('bumps updated_at and updated_by_user_id and changes nothing else', async () => {
      const { actor, collection } = await owner();
      const wanted = await create(actor, collection.id, {
        ...wantedBook,
        notes: 'Prezent?',
        book: { publisher: 'Iskry' },
      });

      const owned = await markOwned(actor, wanted.id);

      expect(Date.parse(owned.updatedAt)).toBeGreaterThan(Date.parse(wanted.updatedAt));
      expect((await storedRow(wanted.id)).updatedByUserId).toBe(actor.userId);
      expect(owned).toEqual({
        ...wanted,
        ownershipStatus: 'owned',
        purchase: { price: null, date: null },
        updatedAt: owned.updatedAt,
      });
    });

    it('refuses an owned item with item.notWanted and changes nothing', async () => {
      const { actor, collection } = await owner();
      const item = await create(actor, collection.id, {
        ...minimalBook,
        purchasePrice: { amountMinor: 3990, currency: 'PLN' },
      });

      await expect(markOwned(actor, item.id, { purchaseDate: '2026-12-06' })).rejects.toEqual(
        new Conflict('item.notWanted'),
      );
      expect(await catalog.getItem(actor, item.id)).toEqual(item);
    });

    it('lets only one of two people pressing "Mam to" at once win', async () => {
      const { actor, collection } = await owner();
      const wanted = await create(actor, collection.id, wantedBook);

      const results = await Promise.allSettled([
        markOwned(actor, wanted.id, { purchasePrice: { amountMinor: 100, currency: 'PLN' } }),
        markOwned(actor, wanted.id, { purchasePrice: { amountMinor: 200, currency: 'PLN' } }),
      ]);

      expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
      expect(results.find(({ status }) => status === 'rejected')).toEqual({
        status: 'rejected',
        reason: new Conflict('item.notWanted'),
      });
    });

    it("is NotFound for someone else's item, a deleted one and an unknown id", async () => {
      const { actor, collection } = await owner();
      const item = await create(actor, collection.id, wantedBook);
      const deleted = await create(actor, collection.id, wantedBook);
      await catalog.deleteItem(actor, deleted.id);

      await expect(markOwned(await person(), item.id)).rejects.toEqual(
        new NotFound('common.notFound'),
      );
      for (const id of [deleted.id, '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e5f', 'nie-uuid']) {
        await expect(markOwned(actor, id)).rejects.toEqual(new NotFound('common.notFound'));
      }
      expect(await catalog.getItem(actor, item.id)).toEqual(item);
    });
  });

  describe('moveItem', () => {
    /** An owner with two collections, "Dom" and "Działka". */
    async function ownerOfTwo() {
      const { actor, collection: home } = await owner('Dom');
      const garden = await collections.createCollection(actor, { name: 'Działka' });
      return { actor, home, garden };
    }

    it('clears the shelf, matches the tags by name whatever the case and creates missing ones', async () => {
      const { actor, home, garden } = await ownerOfTwo();
      const salon = await catalog.createShelf(actor, home.id, { name: 'Salon' });
      const gift = await catalog.createTag(actor, home.id, { name: 'prezent' });
      const favourite = await catalog.createTag(actor, home.id, { name: 'ulubione' });
      const giftThere = await catalog.createTag(actor, garden.id, { name: 'Prezent' });
      const item = await create(actor, home.id, {
        ...minimalBook,
        shelfId: salon.id,
        tagIds: [gift.id, favourite.id],
      });

      const moved = await move(actor, item.id, garden.id);

      expect(moved.collection).toEqual({ id: garden.id, name: 'Działka', role: 'owner' });
      expect(moved.shelf).toBeNull();
      const favouriteThere = (await catalog.listTags(actor, garden.id)).find(
        ({ name }) => name === 'ulubione',
      );
      expect(moved.tags).toEqual([
        { id: giftThere.id, name: 'Prezent' },
        { id: favouriteThere?.id, name: 'ulubione' },
      ]);
      expect(await catalog.getItem(actor, item.id)).toEqual(moved);
    });

    it('keeps every other field and bumps updated_at and updated_by_user_id', async () => {
      const { actor, home, garden } = await ownerOfTwo();
      const item = await create(actor, home.id, {
        ...minimalBook,
        ownershipStatus: 'wanted',
        priority: 'high',
        rating: 4,
        consumed: true,
        purchasePrice: { amountMinor: 3990, currency: 'PLN' },
        purchaseDate: '2026-01-02',
        notes: 'Od babci.',
        credits: [{ role: 'author', newCreator: { name: 'Stanisław Lem', sortName: 'Lem, S.' } }],
        genreIds: [(await catalog.listGenres('book'))[0].id],
        book: { publisher: 'Iskry', isbn: '9788370541538' },
      });
      const before = await storedRow(item.id);

      const moved = await move(actor, item.id, garden.id);

      expect(moved).toEqual({
        ...item,
        collection: { id: garden.id, name: 'Działka', role: 'owner' },
        updatedAt: moved.updatedAt,
      });
      expect(Date.parse(moved.updatedAt)).toBeGreaterThan(Date.parse(item.updatedAt));
      const after = await storedRow(item.id);
      expect(after).toEqual({
        ...before,
        collectionId: garden.id,
        updatedAt: after.updatedAt,
        updatedByUserId: actor.userId,
      });
    });

    it('leaves the tags behind in the old collection', async () => {
      const { actor, home, garden } = await ownerOfTwo();
      const gift = await catalog.createTag(actor, home.id, { name: 'prezent' });
      const item = await create(actor, home.id, { ...minimalBook, tagIds: [gift.id] });

      await move(actor, item.id, garden.id);

      expect(await catalog.listTags(actor, home.id)).toEqual([
        { id: gift.id, name: 'prezent', itemCount: 0 },
      ]);
      expect(await catalog.listTags(actor, garden.id)).toEqual([
        { id: expect.any(String), name: 'prezent', itemCount: 1 },
      ]);
    });

    it('refuses the collection the item is already in and changes nothing', async () => {
      const { actor, home } = await ownerOfTwo();
      const item = await create(actor, home.id, minimalBook);

      await expect(move(actor, item.id, home.id)).rejects.toEqual(
        new ValidationFailed('item.moveToSameCollection', { field: 'collectionId' }),
      );
      expect(await catalog.getItem(actor, item.id)).toEqual(item);
    });

    it("is NotFound for another person's collection and changes nothing", async () => {
      const { actor, home } = await ownerOfTwo();
      const { collection: theirs } = await owner('Cudza');
      const gift = await catalog.createTag(actor, home.id, { name: 'prezent' });
      const item = await create(actor, home.id, { ...minimalBook, tagIds: [gift.id] });

      await expect(move(actor, item.id, theirs.id)).rejects.toEqual(
        new NotFound('common.notFound'),
      );
      expect(await catalog.getItem(actor, item.id)).toEqual(item);
    });

    it("is NotFound for someone else's item, a deleted one and an unknown id", async () => {
      const { actor, home, garden } = await ownerOfTwo();
      const item = await create(actor, home.id, minimalBook);
      const deleted = await create(actor, home.id, minimalBook);
      await catalog.deleteItem(actor, deleted.id);
      const stranger = await owner('Obca');

      await expect(move(stranger.actor, item.id, stranger.collection.id)).rejects.toEqual(
        new NotFound('common.notFound'),
      );
      for (const id of [deleted.id, '01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e5f', 'nie-uuid']) {
        await expect(move(actor, id, garden.id)).rejects.toEqual(new NotFound('common.notFound'));
      }
      expect(await catalog.getItem(actor, item.id)).toEqual(item);
    });
  });

  describe('listCollectionItems', () => {
    it('lists the newest first, 50 per page', async () => {
      const { actor, collection } = await owner();
      const titles = Array.from({ length: 52 }, (_, i) => `Pozycja ${i + 1}`);
      for (const title of titles) await create(actor, collection.id, { ...minimalBook, title });

      const first = await catalog.listCollectionItems(actor, collection.id);
      expect(first.items).toHaveLength(50);
      expect(first.items[0]).toEqual({
        id: expect.any(String),
        itemType: 'book',
        title: 'Pozycja 52',
        firstCreator: null,
        cover: null,
        photo: null,
      });
      expect(first.nextCursor).toBe(first.items[49].id);

      const second = await catalog.listCollectionItems(actor, collection.id, {
        cursor: first.nextCursor ?? undefined,
      });
      expect(second.items.map((item) => item.title)).toEqual(['Pozycja 2', 'Pozycja 1']);
      expect(second.nextCursor).toBeNull();
    });

    it('lists only the collection’s own items', async () => {
      const { actor, collection: dom } = await owner('Dom');
      const winyle = await collections.createCollection(actor, { name: 'Winyle' });
      await create(actor, dom.id, minimalBook);
      await create(actor, winyle.id, {
        itemType: 'vinyl',
        title: 'Astigmatic',
        ownershipStatus: 'owned',
        vinyl: {},
      });

      const page = await catalog.listCollectionItems(actor, winyle.id);

      expect(page).toEqual({
        items: [
          {
            id: expect.any(String),
            itemType: 'vinyl',
            title: 'Astigmatic',
            firstCreator: null,
            cover: null,
            photo: null,
          },
        ],
        nextCursor: null,
      });
    });

    it("is NotFound for someone else's collection", async () => {
      const { collection } = await owner();

      await expect(catalog.listCollectionItems(await person(), collection.id)).rejects.toEqual(
        new NotFound('common.notFound'),
      );
    });

    it('shows the creator credited first', async () => {
      const { actor, collection } = await owner();
      await create(actor, collection.id, {
        ...minimalBook,
        credits: [
          { newCreator: { name: 'Stanisław Lem' }, role: 'author' },
          { newCreator: { name: 'Bill Johnston' }, role: 'translator' },
        ],
      });

      const page = await catalog.listCollectionItems(actor, collection.id);

      expect(page.items).toEqual([expect.objectContaining({ firstCreator: 'Stanisław Lem' })]);
    });
  });

  describe('credits', () => {
    /** A book crediting `credits`, as created. */
    const bookCrediting = async (actor: Actor, collectionId: string, credits: CreditRequest[]) =>
      create(actor, collectionId, { ...minimalBook, credits });

    it('creates new creators and links existing ones, in the given order', async () => {
      const { actor, collection } = await owner();
      const first = await bookCrediting(actor, collection.id, [
        { newCreator: { name: 'Olga Tokarczuk', sortName: 'Tokarczuk, Olga' }, role: 'author' },
      ]);
      const tokarczuk = first.credits[0].creator;

      const second = await bookCrediting(actor, collection.id, [
        { newCreator: { name: 'Jennifer Croft' }, role: 'translator' },
        { creatorId: tokarczuk.id, role: 'author' },
      ]);

      expect(tokarczuk).toEqual({
        id: expect.any(String),
        name: 'Olga Tokarczuk',
        sortName: 'Tokarczuk, Olga',
      });
      expect(second.credits).toEqual([
        {
          creator: { id: expect.any(String), name: 'Jennifer Croft', sortName: null },
          role: 'translator',
          position: 0,
        },
        { creator: tokarczuk, role: 'author', position: 1 },
      ]);
      expect(await catalog.getItem(actor, second.id)).toEqual(second);
    });

    it('normalises typed names: NFC, trimmed, whitespace collapsed', async () => {
      const { actor, collection } = await owner();

      const item = await bookCrediting(actor, collection.id, [
        {
          newCreator: { name: '  Stanisláw \t  Lem ', sortName: ' Lem,   Stanisław ' },
          role: 'author',
        },
      ]);

      expect(item.credits[0].creator).toMatchObject({
        name: 'Stanisláw Lem',
        sortName: 'Lem, Stanisław',
      });
    });

    it('always creates a new creator for "Utwórz", even when the name exists', async () => {
      const { actor, collection } = await owner();
      const first = await bookCrediting(actor, collection.id, [
        { newCreator: { name: 'Jan Kowalski' }, role: 'author' },
      ]);

      const second = await bookCrediting(actor, collection.id, [
        { newCreator: { name: 'Jan Kowalski' }, role: 'author' },
      ]);

      expect(second.credits[0].creator.id).not.toBe(first.credits[0].creator.id);
    });

    it('replaces the credits on edit', async () => {
      const { actor, collection } = await owner();
      const created = await bookCrediting(actor, collection.id, [
        { newCreator: { name: 'Stanisław Lem' }, role: 'author' },
        { newCreator: { name: 'Bill Johnston' }, role: 'translator' },
      ]);
      const [lem, johnston] = created.credits.map(({ creator }) => creator);

      const updated = await update(actor, created.id, {
        ...minimalBook,
        credits: [
          { creatorId: johnston.id, role: 'translator' },
          { creatorId: lem.id, role: 'author' },
        ],
      });
      const cleared = await update(actor, created.id, minimalBook);

      expect(updated.credits).toEqual([
        { creator: johnston, role: 'translator', position: 0 },
        { creator: lem, role: 'author', position: 1 },
      ]);
      expect(cleared.credits).toEqual([]);
    });

    it('puts the credited names and sort names into search_text', async () => {
      const { actor, collection } = await owner();

      const item = await bookCrediting(actor, collection.id, [
        { newCreator: { name: 'Olga Tokarczuk', sortName: 'Tokarczuk, Olga' }, role: 'author' },
      ]);

      expect((await storedRow(item.id)).searchText).toBe('solaris olga tokarczuk tokarczuk, olga');
    });

    it.each([
      ['a translator on a vinyl record', 'vinyl', 'translator'],
      ['an artist on a book', 'book', 'artist'],
    ] as const)('refuses %s and saves nothing', async (_case, itemType, role) => {
      const { actor, collection } = await owner();
      const body: CreateItemRequest =
        itemType === 'book'
          ? { ...minimalBook, credits: [{ newCreator: { name: 'Ktoś' }, role }] }
          : {
              itemType,
              title: 'Astigmatic',
              ownershipStatus: 'owned',
              vinyl: {},
              credits: [{ newCreator: { name: 'Ktoś' }, role }],
            };

      await expect(create(actor, collection.id, body)).rejects.toEqual(
        new ValidationFailed('item.roleNotAllowed', { field: 'credits', index: 0, role }),
      );
      expect((await catalog.listCollectionItems(actor, collection.id)).items).toEqual([]);
    });

    it('refuses the same creator twice, on create and on edit', async () => {
      const { actor, collection } = await owner();
      const item = await bookCrediting(actor, collection.id, [
        { newCreator: { name: 'Stanisław Lem' }, role: 'author' },
      ]);
      const lem = item.credits[0].creator;
      const twice: CreditRequest[] = [
        { creatorId: lem.id, role: 'author' },
        { creatorId: lem.id, role: 'translator' },
      ];
      const refusal = new ValidationFailed('item.creatorCreditedTwice', {
        field: 'credits',
        creatorId: lem.id,
      });

      await expect(bookCrediting(actor, collection.id, twice)).rejects.toEqual(refusal);
      await expect(update(actor, item.id, { ...minimalBook, credits: twice })).rejects.toEqual(
        refusal,
      );
      expect((await catalog.getItem(actor, item.id)).credits).toEqual(item.credits);
    });

    it('refuses an unknown creator id', async () => {
      const { actor, collection } = await owner();

      await expect(
        bookCrediting(actor, collection.id, [
          { creatorId: '0193a0a0-0000-7000-8000-000000000000', role: 'author' },
        ]),
      ).rejects.toEqual(new ValidationFailed('common.invalid', { field: 'credits' }));
    });

    it.each([
      ['an empty new name', [{ newCreator: { name: '   ' }, role: 'author' }]],
      ['an unknown role', [{ newCreator: { name: 'Lem' }, role: 'editor' }]],
      ['neither a creator id nor a new creator', [{ role: 'author' }]],
    ])('is refused by the contract for %s', (_case, credits) => {
      expect(CreateItem.safeParse({ ...minimalBook, credits }).success).toBe(false);
    });
  });

  describe('genres', () => {
    /** A seeded genre of `itemType`'s list, as items carry it. */
    async function genre(itemType: 'book' | 'vinyl', slug: string) {
      const [row] = await database.db
        .select({ id: genres.id, slug: genres.slug, name: genres.namePl })
        .from(genres)
        .where(and(eq(genres.itemType, itemType), eq(genres.slug, slug)));
      return row;
    }

    it('classifies an item with genres and reads them back in their list order', async () => {
      const { actor, collection } = await owner();
      const fantasy = await genre('book', 'fantasy');
      const crime = await genre('book', 'crime-thriller');

      const item = await create(actor, collection.id, {
        ...minimalBook,
        genreIds: [fantasy.id, crime.id, fantasy.id],
      });

      expect(item.genres).toEqual([crime, fantasy]);
      expect(await catalog.getItem(actor, item.id)).toEqual(item);
    });

    it('replaces the genres on edit, and none clears them', async () => {
      const { actor, collection } = await owner();
      const poetry = await genre('book', 'poetry');
      const drama = await genre('book', 'drama');
      const created = await create(actor, collection.id, { ...minimalBook, genreIds: [poetry.id] });

      const updated = await update(actor, created.id, { ...minimalBook, genreIds: [drama.id] });
      const cleared = await update(actor, created.id, minimalBook);

      expect(updated.genres).toEqual([drama]);
      expect(cleared.genres).toEqual([]);
    });

    it("refuses another type's genre, on create and on edit, and saves nothing", async () => {
      const { actor, collection } = await owner();
      const fantasy = await genre('book', 'fantasy');
      const jazz = await genre('vinyl', 'jazz');
      const item = await create(actor, collection.id, { ...minimalBook, genreIds: [fantasy.id] });
      const refusal = new ValidationFailed('item.genreWrongType', {
        field: 'genreIds',
        genreId: jazz.id,
      });

      await expect(
        create(actor, collection.id, { ...minimalBook, genreIds: [fantasy.id, jazz.id] }),
      ).rejects.toEqual(refusal);
      await expect(update(actor, item.id, { ...minimalBook, genreIds: [jazz.id] })).rejects.toEqual(
        refusal,
      );
      expect((await catalog.listCollectionItems(actor, collection.id)).items).toHaveLength(1);
      expect((await catalog.getItem(actor, item.id)).genres).toEqual([fantasy]);
    });

    it('refuses an unknown genre id', async () => {
      const { actor, collection } = await owner();

      await expect(
        create(actor, collection.id, {
          ...minimalBook,
          genreIds: ['0193a0a0-0000-7000-8000-000000000000'],
        }),
      ).rejects.toEqual(new ValidationFailed('common.invalid', { field: 'genreIds' }));
    });

    it("lists each type's genres in order", async () => {
      const books = await catalog.listGenres('book');
      const vinyl = await catalog.listGenres('vinyl');

      expect(books).toHaveLength(28);
      expect(books.slice(0, 3)).toEqual([
        { id: expect.any(String), slug: 'literary-fiction', name: 'Literatura piękna' },
        { id: expect.any(String), slug: 'contemporary-fiction', name: 'Literatura obyczajowa' },
        { id: expect.any(String), slug: 'romance', name: 'Romans' },
      ]);
      expect(vinyl).toHaveLength(20);
      expect(vinyl.map(({ slug }) => slug).slice(0, 3)).toEqual(['rock', 'metal', 'punk']);
      expect(vinyl.at(-1)?.name).toBe('Poezja śpiewana i piosenka aktorska');
    });

    it('hides a retired genre from the list but keeps it on the item, through an edit too', async () => {
      const { actor, collection } = await owner();
      const [retired] = await database.db
        .insert(genres)
        .values({
          slug: 'retired-for-a-test',
          itemType: 'book',
          namePl: 'Wycofany',
          sortOrder: 900,
          retired: true,
        })
        .returning({ id: genres.id, slug: genres.slug, name: genres.namePl });

      const item = await create(actor, collection.id, { ...minimalBook, genreIds: [retired.id] });
      const edited = await update(actor, item.id, {
        ...minimalBook,
        title: 'Solaris (wyd. 2)',
        genreIds: [retired.id],
      });

      expect(item.genres).toEqual([retired]);
      expect(edited.genres).toEqual([retired]);
      expect(await catalog.listGenres('book')).not.toContainEqual(retired);
      expect(await catalog.listGenres('book')).toHaveLength(28);
    });
  });

  describe('shelves and tags', () => {
    /** The four operations of one kind, and what each refuses with. */
    const KINDS = [
      {
        kind: 'shelf',
        list: (actor: Actor, collectionId: string) => catalog.listShelves(actor, collectionId),
        add: (actor: Actor, collectionId: string, name: string) =>
          catalog.createShelf(actor, collectionId, { name }),
        rename: (actor: Actor, id: string, name: string) =>
          catalog.renameShelf(actor, id, { name }),
        remove: (actor: Actor, id: string) => catalog.deleteShelf(actor, id),
        nameTaken: 'shelf.nameTaken',
      },
      {
        kind: 'tag',
        list: (actor: Actor, collectionId: string) => catalog.listTags(actor, collectionId),
        add: (actor: Actor, collectionId: string, name: string) =>
          catalog.createTag(actor, collectionId, { name }),
        rename: (actor: Actor, id: string, name: string) => catalog.renameTag(actor, id, { name }),
        remove: (actor: Actor, id: string) => catalog.deleteTag(actor, id),
        nameTaken: 'tag.nameTaken',
      },
    ] as const;

    describe.each(KINDS)('$kind', ({ list, add, rename, remove, nameTaken }) => {
      it('creates, lists in Polish alphabetical order, renames and deletes', async () => {
        const { actor, collection } = await owner();

        const salon = await add(actor, collection.id, '  Salon ');
        const bathroom = await add(actor, collection.id, 'Łazienka');
        await add(actor, collection.id, 'Lodówka');
        await rename(actor, salon.id, 'Sypialnia');
        await remove(actor, bathroom.id);

        expect(salon).toEqual({ id: expect.any(String), name: 'Salon' });
        expect(await list(actor, collection.id)).toEqual([
          { id: expect.any(String), name: 'Lodówka', itemCount: 0 },
          { id: salon.id, name: 'Sypialnia', itemCount: 0 },
        ]);
      });

      it('sorts Polish letters after their base letter', async () => {
        const { actor, collection } = await owner();
        for (const name of ['Łazienka', 'Lodówka', 'Mansarda'])
          await add(actor, collection.id, name);

        expect((await list(actor, collection.id)).map(({ name }) => name)).toEqual([
          'Lodówka',
          'Łazienka',
          'Mansarda',
        ]);
      });

      it('keeps names unique in a collection ignoring case, not across collections', async () => {
        const { actor, collection } = await owner();
        const other = await collections.createCollection(actor, { name: 'Działka' });
        const salon = await add(actor, collection.id, 'Salon');
        const kitchen = await add(actor, collection.id, 'Kuchnia');
        const taken = new Conflict(nameTaken, { field: 'name' });

        await expect(add(actor, collection.id, 'SALON')).rejects.toEqual(taken);
        await expect(rename(actor, kitchen.id, 'salon')).rejects.toEqual(taken);
        expect(await rename(actor, salon.id, 'SALON')).toEqual({ id: salon.id, name: 'SALON' });
        expect(await add(actor, other.id, 'Salon')).toMatchObject({ name: 'Salon' });
      });

      it('refuses a name that is empty or longer than 50 characters', async () => {
        const { actor, collection } = await owner();
        const invalid = new ValidationFailed('common.invalid', { field: 'name' });

        await expect(add(actor, collection.id, '   ')).rejects.toEqual(invalid);
        await expect(add(actor, collection.id, 'x'.repeat(51))).rejects.toEqual(invalid);
        expect(await add(actor, collection.id, 'x'.repeat(50))).toMatchObject({
          name: 'x'.repeat(50),
        });
      });

      it("is NotFound in someone else's collection, a deleted one and for unknown ids", async () => {
        const { actor, collection } = await owner();
        const stranger = await person();
        const salon = await add(actor, collection.id, 'Salon');

        await expect(list(stranger, collection.id)).rejects.toBeInstanceOf(NotFound);
        await expect(add(stranger, collection.id, 'Hol')).rejects.toBeInstanceOf(NotFound);
        await expect(rename(stranger, salon.id, 'Hol')).rejects.toBeInstanceOf(NotFound);
        await expect(remove(stranger, salon.id)).rejects.toBeInstanceOf(NotFound);
        await expect(remove(actor, 'not-a-uuid')).rejects.toBeInstanceOf(NotFound);
        await expect(remove(actor, '0193a0a0-0000-7000-8000-000000000000')).rejects.toBeInstanceOf(
          NotFound,
        );
        await collections.deleteCollection(actor, collection.id);
        await expect(rename(actor, salon.id, 'Hol')).rejects.toBeInstanceOf(NotFound);
      });
    });

    it('puts an item on a shelf with tags, replaces them on edit and clears them with none', async () => {
      const { actor, collection } = await owner();
      const salon = await catalog.createShelf(actor, collection.id, { name: 'Salon' });
      const bedroom = await catalog.createShelf(actor, collection.id, { name: 'Sypialnia' });
      const gift = await catalog.createTag(actor, collection.id, { name: 'prezent' });
      const favourite = await catalog.createTag(actor, collection.id, { name: 'ulubione' });
      const forSale = await catalog.createTag(actor, collection.id, { name: 'do-sprzedania' });

      const item = await create(actor, collection.id, {
        ...minimalBook,
        shelfId: salon.id,
        tagIds: [favourite.id, gift.id, favourite.id],
      });
      expect(item).toMatchObject({ shelf: salon, tags: [gift, favourite] });
      expect(await catalog.getItem(actor, item.id)).toEqual(item);

      const moved = await update(actor, item.id, {
        ...minimalBook,
        shelfId: bedroom.id,
        tagIds: [forSale.id],
      });
      expect(moved).toMatchObject({ shelf: bedroom, tags: [forSale] });

      const cleared = await update(actor, item.id, minimalBook);
      expect(cleared).toMatchObject({ shelf: null, tags: [] });
      expect(await catalog.listShelves(actor, collection.id)).toEqual([
        { ...salon, itemCount: 0 },
        { ...bedroom, itemCount: 0 },
      ]);
    });

    it("refuses another collection's shelf or tag, on create and on edit, and saves nothing", async () => {
      const { actor, collection } = await owner();
      const other = await collections.createCollection(actor, { name: 'Działka' });
      const ownShelf = await catalog.createShelf(actor, collection.id, { name: 'Salon' });
      const foreignShelf = await catalog.createShelf(actor, other.id, { name: 'Szopa' });
      const foreignTag = await catalog.createTag(actor, other.id, { name: 'prezent' });
      const item = await create(actor, collection.id, { ...minimalBook, shelfId: ownShelf.id });

      await expect(
        create(actor, collection.id, { ...minimalBook, shelfId: foreignShelf.id }),
      ).rejects.toEqual(
        new ValidationFailed('organisation.otherCollection', {
          field: 'shelfId',
          shelfId: foreignShelf.id,
        }),
      );
      await expect(
        update(actor, item.id, { ...minimalBook, tagIds: [foreignTag.id] }),
      ).rejects.toEqual(
        new ValidationFailed('organisation.otherCollection', {
          field: 'tagIds',
          tagId: foreignTag.id,
        }),
      );
      expect((await catalog.listCollectionItems(actor, collection.id)).items).toHaveLength(1);
      expect(await catalog.getItem(actor, item.id)).toMatchObject({ shelf: ownShelf, tags: [] });
    });

    it('refuses an unknown shelf or tag id', async () => {
      const { actor, collection } = await owner();
      const unknown = '0193a0a0-0000-7000-8000-000000000000';

      await expect(
        create(actor, collection.id, { ...minimalBook, shelfId: unknown }),
      ).rejects.toEqual(new ValidationFailed('common.invalid', { field: 'shelfId' }));
      await expect(
        create(actor, collection.id, { ...minimalBook, tagIds: [unknown] }),
      ).rejects.toEqual(new ValidationFailed('common.invalid', { field: 'tagIds' }));
    });

    it("counts a shelf's live items and leaves them without a shelf, unbumped, when it is deleted", async () => {
      const { actor, collection } = await owner();
      const salon = await catalog.createShelf(actor, collection.id, { name: 'Salon' });
      const onSalon = { ...minimalBook, shelfId: salon.id };
      const kept = await create(actor, collection.id, onSalon);
      const deleted = await create(actor, collection.id, onSalon);
      await create(actor, collection.id, minimalBook);
      await catalog.deleteItem(actor, deleted.id);

      expect(await catalog.listShelves(actor, collection.id)).toEqual([{ ...salon, itemCount: 1 }]);

      const before = await storedRow(kept.id);
      await catalog.deleteShelf(actor, salon.id);

      expect(await storedRow(kept.id)).toEqual({ ...before, shelfId: null });
      expect(await catalog.listShelves(actor, collection.id)).toEqual([]);
    });

    it("counts a tag's live items and takes it off them, unbumped, when it is deleted", async () => {
      const { actor, collection } = await owner();
      const gift = await catalog.createTag(actor, collection.id, { name: 'prezent' });
      const favourite = await catalog.createTag(actor, collection.id, { name: 'ulubione' });
      const kept = await create(actor, collection.id, {
        ...minimalBook,
        tagIds: [gift.id, favourite.id],
      });
      const deleted = await create(actor, collection.id, { ...minimalBook, tagIds: [gift.id] });
      await catalog.deleteItem(actor, deleted.id);

      expect(await catalog.listTags(actor, collection.id)).toEqual([
        { ...gift, itemCount: 1 },
        { ...favourite, itemCount: 1 },
      ]);

      const before = await storedRow(kept.id);
      await catalog.deleteTag(actor, gift.id);

      expect(await storedRow(kept.id)).toEqual(before);
      expect(await database.db.select().from(itemTags).where(eq(itemTags.itemId, kept.id))).toEqual(
        [{ itemId: kept.id, tagId: favourite.id }],
      );
    });
  });

  describe('photos', () => {
    /** A small JPEG uploaded by `actor`, linked to nothing yet. */
    const upload = async (actor: Actor) =>
      media.uploadPhoto(
        actor,
        await sharp({ create: { width: 60, height: 40, channels: 3, background: '#335' } })
          .jpeg()
          .toBuffer(),
      );

    /** The picture of an uploaded photo, as items show it (the contract drops `imageId`). */
    const pictureOf = (photo: UploadedPhoto) => Picture.parse(photo);

    const notLinkable = (imageId: string) => new ValidationFailed('image.notLinkable', { imageId });

    it('links a photo uploaded in the add form and shows it on the item and in the list', async () => {
      const { actor, collection } = await owner();
      const photo = await upload(actor);

      const created = await create(actor, collection.id, {
        ...minimalBook,
        photoImageId: photo.imageId,
      });

      expect(created).toMatchObject({ cover: null, photo: pictureOf(photo) });
      expect(Item.parse(created)).toEqual(created);
      expect((await catalog.listCollectionItems(actor, collection.id)).items).toEqual([
        expect.objectContaining({ id: created.id, cover: null, photo: pictureOf(photo) }),
      ]);
    });

    it("refuses someone else's photo and one another item has, creating nothing", async () => {
      const { actor, collection } = await owner();
      const { actor: other } = await owner();
      const theirs = await upload(other);
      const taken = await upload(actor);
      await create(actor, collection.id, { ...minimalBook, photoImageId: taken.imageId });

      for (const imageId of [theirs.imageId, taken.imageId]) {
        await expect(
          create(actor, collection.id, { ...minimalBook, title: 'Odmowa', photoImageId: imageId }),
        ).rejects.toEqual(notLinkable(imageId));
      }
      const titles = (await catalog.listCollectionItems(actor, collection.id)).items.map(
        ({ title }) => title,
      );
      expect(titles).toEqual(['Solaris']);
    });

    it('replaces the photo, only unlinking the old one, and bumps updated_*', async () => {
      const { actor, collection } = await owner();
      const first = await upload(actor);
      const second = await upload(actor);
      const item = await create(actor, collection.id, {
        ...minimalBook,
        photoImageId: first.imageId,
      });

      const replaced = await catalog.setPhoto(actor, item.id, { imageId: second.imageId });

      expect(replaced.photo).toEqual(pictureOf(second));
      expect(Date.parse(replaced.updatedAt)).toBeGreaterThan(Date.parse(item.updatedAt));
      expect((await storedRow(item.id)).updatedByUserId).toBe(actor.userId);
      // The old photo is still stored, and free to link again.
      expect((await media.pictures([first.imageId])).get(first.imageId)).toEqual(pictureOf(first));
      const other = await create(actor, collection.id, {
        ...minimalBook,
        photoImageId: first.imageId,
      });
      expect(other.photo).toEqual(pictureOf(first));
    });

    it("refuses a photo on another item, also a deleted one, and someone else's", async () => {
      const { actor, collection } = await owner();
      const { actor: other } = await owner();
      const onLive = await upload(actor);
      const onDeleted = await upload(actor);
      const theirs = await upload(other);
      await create(actor, collection.id, { ...minimalBook, photoImageId: onLive.imageId });
      const deleted = await create(actor, collection.id, {
        ...minimalBook,
        photoImageId: onDeleted.imageId,
      });
      await catalog.deleteItem(actor, deleted.id);
      const item = await create(actor, collection.id, minimalBook);

      for (const { imageId } of [onLive, onDeleted, theirs]) {
        await expect(catalog.setPhoto(actor, item.id, { imageId })).rejects.toEqual(
          notLinkable(imageId),
        );
      }
      expect((await catalog.getItem(actor, item.id)).photo).toBeNull();
    });

    it('keeps the photo when the item is set to its own photo again', async () => {
      const { actor, collection } = await owner();
      const photo = await upload(actor);
      const item = await create(actor, collection.id, {
        ...minimalBook,
        photoImageId: photo.imageId,
      });

      const same = await catalog.setPhoto(actor, item.id, { imageId: photo.imageId });

      expect(same.photo).toEqual(pictureOf(photo));
    });

    it('removes the photo and bumps updated_*', async () => {
      const { actor, collection } = await owner();
      const photo = await upload(actor);
      const item = await create(actor, collection.id, {
        ...minimalBook,
        photoImageId: photo.imageId,
      });

      const removed = await catalog.removePhoto(actor, item.id);

      expect(removed.photo).toBeNull();
      expect(Date.parse(removed.updatedAt)).toBeGreaterThan(Date.parse(item.updatedAt));
      expect(await catalog.getItem(actor, item.id)).toEqual(removed);
    });

    it("can't touch the photo of someone else's or a deleted item", async () => {
      const { actor, collection } = await owner();
      const { actor: other } = await owner();
      const theirPhoto = await upload(other);
      const item = await create(actor, collection.id, minimalBook);
      const deleted = await create(actor, collection.id, minimalBook);
      await catalog.deleteItem(actor, deleted.id);
      const own = await upload(actor);

      await expect(
        catalog.setPhoto(other, item.id, { imageId: theirPhoto.imageId }),
      ).rejects.toEqual(new NotFound('common.notFound'));
      await expect(catalog.removePhoto(other, item.id)).rejects.toEqual(
        new NotFound('common.notFound'),
      );
      await expect(catalog.setPhoto(actor, deleted.id, { imageId: own.imageId })).rejects.toEqual(
        new NotFound('common.notFound'),
      );
    });

    it('refuses a photo the orphan sweep removed after it was checked, creating nothing', async () => {
      const { actor, collection } = await owner();
      const item = await create(actor, collection.id, { ...minimalBook, title: 'Bez zdjęcia' });
      const swept = randomUUID();
      // The check passed while the image still existed; the sweep removed it before the write.
      vi.spyOn(media, 'assertOwnPhoto').mockResolvedValue(undefined);
      try {
        await expect(
          create(actor, collection.id, { ...minimalBook, title: 'Odmowa', photoImageId: swept }),
        ).rejects.toEqual(notLinkable(swept));
        await expect(catalog.setPhoto(actor, item.id, { imageId: swept })).rejects.toEqual(
          notLinkable(swept),
        );
      } finally {
        vi.restoreAllMocks();
      }
      const titles = (await catalog.listCollectionItems(actor, collection.id)).items.map(
        ({ title }) => title,
      );
      expect(titles).toEqual(['Bez zdjęcia']);
    });

    it('keeps the photo through an edit and a move', async () => {
      const { actor, collection } = await owner();
      const garden = await collections.createCollection(actor, { name: 'Działka' });
      const photo = await upload(actor);
      const item = await create(actor, collection.id, {
        ...minimalBook,
        photoImageId: photo.imageId,
      });

      const edited = await update(actor, item.id, { ...minimalBook, title: 'Solaris (wyd. 2)' });
      const moved = await move(actor, item.id, garden.id);

      expect(edited.photo).toEqual(pictureOf(photo));
      expect(moved.photo).toEqual(pictureOf(photo));
    });
  });

  describe('catalogImageReferences', () => {
    const upload = async (actor: Actor) =>
      (
        await media.uploadPhoto(
          actor,
          await sharp({ create: { width: 60, height: 40, channels: 3, background: '#533' } })
            .jpeg()
            .toBuffer(),
        )
      ).imageId;

    it('reports covers and photos of every item, deleted items and collections included', async () => {
      const { actor, collection } = await owner();
      const [asPhoto, asCover, ofDeletedItem, inDeletedCollection, unlinked, replaced] =
        await Promise.all(Array.from({ length: 6 }, () => upload(actor)));
      await create(actor, collection.id, { ...minimalBook, photoImageId: asPhoto });
      // Covers come from metadata sources (from-candidate.spec.ts); written here directly.
      const withCover = await create(actor, collection.id, minimalBook);
      await database.db
        .update(items)
        .set({ coverImageId: asCover })
        .where(eq(items.id, withCover.id));
      const deleted = await create(actor, collection.id, {
        ...minimalBook,
        photoImageId: ofDeletedItem,
      });
      await catalog.deleteItem(actor, deleted.id);
      const inGone = await collections.createCollection(actor, { name: 'Piwnica' });
      await create(actor, inGone.id, { ...minimalBook, photoImageId: inDeletedCollection });
      await collections.deleteCollection(actor, inGone.id);
      const swapped = await create(actor, collection.id, {
        ...minimalBook,
        photoImageId: replaced,
      });
      await catalog.setPhoto(actor, swapped.id, { imageId: await upload(actor) });

      const all = [asPhoto, asCover, ofDeletedItem, inDeletedCollection, unlinked, replaced];
      const referenced = await database.db.transaction((tx) =>
        catalogImageReferences.referencedAmong(all, tx),
      );

      expect(referenced).toEqual(new Set([asPhoto, asCover, ofDeletedItem, inDeletedCollection]));
      expect(
        await database.db.transaction((tx) => catalogImageReferences.referencedAmong([], tx)),
      ).toEqual(new Set());
    });
  });

  describe('searchCreators', () => {
    /**
     * Creates the creators by crediting them on a book. The tests share the database, so each
     * one names its creators with a word no other test uses.
     */
    async function creatorsNamed(...names: (string | [name: string, sortName: string])[]) {
      const { actor, collection } = await owner();
      const item = await create(actor, collection.id, {
        ...minimalBook,
        credits: names.map((name) => ({
          newCreator: typeof name === 'string' ? { name } : { name: name[0], sortName: name[1] },
          role: 'author',
        })),
      });
      return item.credits.map(({ creator }) => creator);
    }

    const namesFound = async (query: string) =>
      (await catalog.searchCreators(query)).map(({ name }) => name);

    it('finds a creator by the sort name, ignoring case', async () => {
      const [szymborska] = await creatorsNamed(['Wisława Szymborska', 'Szymborska, Wisława']);

      expect(await catalog.searchCreators('szymborska, wisława')).toEqual([szymborska]);
      expect(await namesFound('WISŁAWA SZYM')).toEqual(['Wisława Szymborska']);
    });

    it('ignores diacritics on both sides, ł included', async () => {
      await creatorsNamed('Michał Żółtowski');

      expect(await namesFound('michal zoltowski')).toEqual(['Michał Żółtowski']);
      expect(await namesFound('ŻÓŁTOW')).toEqual(['Michał Żółtowski']);
    });

    it('matches within the name, prefix matches first, then alphabetically', async () => {
      await creatorsNamed('Anna Quorkowska', 'Quorkowski Band', 'Ewa Quorkowska', [
        'Jan Nowak',
        'Quorkowski, Jan',
      ]);

      expect(await namesFound('quork')).toEqual([
        'Jan Nowak',
        'Quorkowski Band',
        'Anna Quorkowska',
        'Ewa Quorkowska',
      ]);
    });

    it('never matches across the name and the sort name', async () => {
      await creatorsNamed(['Wit Brzęczyszczykiewicz', 'Brzęczyszczykiewicz, Wit']);

      expect(await namesFound('brzeczyszczykiewicz brzeczyszczykiewicz')).toEqual([]);
    });

    it('offers at most 10', async () => {
      await creatorsNamed(...Array.from({ length: 12 }, (_, i) => `Zyxwer ${i}`));

      expect(await namesFound('zyxwer')).toHaveLength(10);
    });

    it('takes % and _ literally', async () => {
      await creatorsNamed('Procent 100% Grupa', 'Procent 1000 Grupa');

      expect(await namesFound('100%')).toEqual(['Procent 100% Grupa']);
      expect(await namesFound('procent 10_')).toEqual([]);
    });
  });
});
