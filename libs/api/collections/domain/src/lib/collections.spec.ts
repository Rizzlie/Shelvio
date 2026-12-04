import { FakeClock } from '@shelvio/api/clock/testing';
import { collections, users } from '@shelvio/api/db';
import { useTestDatabase } from '@shelvio/api/db/testing';
import { NotFound, ValidationFailed } from '@shelvio/api/errors';
import type { Actor } from '@shelvio/api/identity/domain';
import { eq } from 'drizzle-orm';
import { COLLECTION_ACTIONS } from './access';
import { Collections } from './collections';

describe('Collections', () => {
  const database = useTestDatabase();
  const clock = new FakeClock('2026-12-04T10:00:00Z');
  let ops: Collections;

  beforeAll(() => {
    ops = new Collections({ db: database.db, clock });
  });

  /** A person with an account; Identity owns users, so the test writes the row itself. */
  async function person(name: string): Promise<Actor> {
    const [row] = await database.db
      .insert(users)
      .values({ googleSub: `sub-${name}`, email: `${name}@example.test`, name })
      .returning({ id: users.id });
    return { userId: row.id };
  }

  /** Every way to reach one collection, each expected to refuse the same way. */
  const everyOperationOn = (actor: Actor, id: string) => ({
    getCollection: () => ops.getCollection(actor, id),
    renameCollection: () => ops.renameCollection(actor, id, { name: 'Nowa nazwa' }),
    deleteCollection: () => ops.deleteCollection(actor, id),
    assertCan: () => ops.assertCan(actor, id, 'collection:view'),
    canSeePurchaseDetails: () => ops.canSeePurchaseDetails(actor, id),
  });

  async function expectNotFoundEverywhere(actor: Actor, id: string) {
    for (const [operation, run] of Object.entries(everyOperationOn(actor, id))) {
      await expect(run(), operation).rejects.toEqual(new NotFound('common.notFound'));
    }
  }

  describe('createCollection', () => {
    it('makes the actor its Owner, with the name trimmed', async () => {
      const ala = await person('ala');

      const created = await ops.createCollection(ala, { name: '  Winyle  ' });

      expect(created).toEqual({ id: expect.any(String), name: 'Winyle', role: 'owner' });
      expect(await ops.getCollection(ala, created.id)).toEqual(created);
    });

    it('accepts a name of 80 characters and allows two collections with the same name', async () => {
      const bea = await person('bea');
      const longest = 'ż'.repeat(80);

      await ops.createCollection(bea, { name: longest });
      await ops.createCollection(bea, { name: 'Dom' });
      await ops.createCollection(bea, { name: 'Dom' });

      expect((await ops.listCollections(bea)).map((c) => c.name)).toEqual(['Dom', 'Dom', longest]);
    });

    it.each(['', '   ', 'x'.repeat(81)])('refuses the name %j', async (name) => {
      const cela = await person(`cela-${name.length}`);

      await expect(ops.createCollection(cela, { name })).rejects.toEqual(
        new ValidationFailed('common.invalid', { field: 'name' }),
      );
      expect(await ops.listCollections(cela)).toEqual([]);
    });
  });

  describe('listCollections', () => {
    it("lists only the actor's own collections, in Polish alphabetical order", async () => {
      const dora = await person('dora');
      const ewa = await person('ewa');
      for (const name of ['Zabawki', 'łódki', 'Lalki', 'ąbc', 'Abc', 'książki']) {
        await ops.createCollection(dora, { name });
      }
      await ops.createCollection(ewa, { name: 'Płyty Ewy' });

      expect((await ops.listCollections(dora)).map((c) => c.name)).toEqual([
        'Abc',
        'ąbc',
        'książki',
        'Lalki',
        'łódki',
        'Zabawki',
      ]);
      expect(await ops.listCollections(ewa)).toEqual([
        { id: expect.any(String), name: 'Płyty Ewy', role: 'owner' },
      ]);
    });
  });

  describe('renameCollection', () => {
    it('gives the collection a new, trimmed name', async () => {
      const fela = await person('fela');
      const { id } = await ops.createCollection(fela, { name: 'Ksiazki' });

      const renamed = await ops.renameCollection(fela, id, { name: ' Książki ' });

      expect(renamed).toEqual({ id, name: 'Książki', role: 'owner' });
      expect(await ops.listCollections(fela)).toEqual([renamed]);
    });

    it('refuses an empty name and keeps the old one', async () => {
      const gosia = await person('gosia');
      const created = await ops.createCollection(gosia, { name: 'Winyle' });

      await expect(ops.renameCollection(gosia, created.id, { name: ' ' })).rejects.toBeInstanceOf(
        ValidationFailed,
      );
      expect(await ops.getCollection(gosia, created.id)).toEqual(created);
    });
  });

  describe('deleteCollection', () => {
    it('hides the collection from every operation, but keeps it in the database', async () => {
      const hela = await person('hela');
      const kept = await ops.createCollection(hela, { name: 'Zostaje' });
      const { id } = await ops.createCollection(hela, { name: 'Do usunięcia' });

      await ops.deleteCollection(hela, id);

      await expectNotFoundEverywhere(hela, id);
      expect(await ops.listCollections(hela)).toEqual([kept]);
      expect(await ops.listCollectionsWhere(hela, 'item:edit')).toEqual([kept]);
      const [row] = await database.db.select().from(collections).where(eq(collections.id, id));
      expect(row).toMatchObject({
        name: 'Do usunięcia',
        deletedAt: clock.now(),
        deletedByUserId: hela.userId,
      });
    });
  });

  describe("someone else's collection", () => {
    it('is NotFound for every operation and stays as it was', async () => {
      const ida = await person('ida');
      const jola = await person('jola');
      const idas = await ops.createCollection(ida, { name: 'Moje płyty' });

      await expectNotFoundEverywhere(jola, idas.id);
      expect(await ops.listCollections(jola)).toEqual([]);
      expect(await ops.getCollection(ida, idas.id)).toEqual(idas);
    });
  });

  it.each(['01936b4e-5f2a-7c3d-8e9f-0a1b2c3d4e5f', 'nie-uuid'])(
    'an unknown collection id (%s) is NotFound',
    async (id) => {
      await expectNotFoundEverywhere(await person(`kasia-${id.length}`), id);
    },
  );

  describe('access for the Owner', () => {
    it('allows every action and shows purchase details', async () => {
      const lena = await person('lena');
      const { id } = await ops.createCollection(lena, { name: 'Dom' });

      for (const action of COLLECTION_ACTIONS) {
        expect(await ops.assertCan(lena, id, action)).toBe('owner');
      }
      expect(await ops.canSeePurchaseDetails(lena, id)).toBe(true);
    });

    it("offers the Owner's collections wherever items may be edited", async () => {
      const mira = await person('mira');
      const nina = await person('nina');
      const winyle = await ops.createCollection(mira, { name: 'Winyle' });
      const dom = await ops.createCollection(mira, { name: 'Dom' });
      await ops.createCollection(nina, { name: 'Nie moja' });

      expect(await ops.listCollectionsWhere(mira, 'item:edit')).toEqual([dom, winyle]);
    });
  });
});
