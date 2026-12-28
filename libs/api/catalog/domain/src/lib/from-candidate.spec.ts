import { FakeClock } from '@shelvio/api/clock/testing';
import { Collections } from '@shelvio/api/collections/domain';
import { creators, users } from '@shelvio/api/db';
import { useTestDatabase } from '@shelvio/api/db/testing';
import { ValidationFailed } from '@shelvio/api/errors';
import type { Actor } from '@shelvio/api/identity/domain';
import {
  COVER_ORIGINS,
  type FakeRecord,
  FakeSource,
  fakeBook,
  fakeVinyl,
  Lookup,
  type MetadataSources,
} from '@shelvio/api/lookup/domain';
import { Media } from '@shelvio/api/media/domain';
import { InMemoryFileStorage } from '@shelvio/api/media/domain/testing';
import {
  type CandidateCreator,
  CreateItem,
  type CreateItemRequest,
  type CreditInput,
  type Item,
} from '@shelvio/shared/contracts';
import { eq, inArray } from 'drizzle-orm';
import type * as z from 'zod';
import { Catalog } from './catalog';
import { creatorSearchText } from './search-text';

type CreditRequest = z.input<typeof CreditInput>;

/** A candidate creator as the web app sends it back with a credit. */
const asCredit = ({ name, sortName, sourceKey, role }: CandidateCreator): CreditRequest => ({
  candidateCreator: { name, sortName, sourceKey },
  role,
});

describe('Catalog: saving from a candidate', () => {
  const database = useTestDatabase();
  const clock = new FakeClock('2026-12-08T10:00:00Z');
  let collections: Collections;

  beforeAll(() => {
    collections = new Collections({ db: database.db, clock });
  });

  /** A Catalog whose lookups answer from these records, per source; Discogs fails if asked. */
  function catalogWith(records: Partial<Record<keyof MetadataSources, FakeRecord[]>>): Catalog {
    const source = (name: keyof MetadataSources) => new FakeSource(records[name] ?? []);
    const lookup = new Lookup({
      sources: {
        bn: source('bn'),
        eisbn: source('eisbn'),
        openlibrary: source('openlibrary'),
        discogs: new FakeSource([], { always: true }),
        musicbrainz: source('musicbrainz'),
      },
      clock,
      coverOrigins: COVER_ORIGINS,
      logger: { log: () => undefined },
    });
    const media = new Media({
      db: database.db,
      storage: new InMemoryFileStorage(),
      isCoverUrl: () => false,
      imageBaseUrl: 'https://img.example.test',
    });
    return new Catalog({ db: database.db, collections, clock, media, lookup });
  }

  let people = 0;
  async function owner(): Promise<{ actor: Actor; collectionId: string }> {
    const name = `candidate-person-${++people}`;
    const [row] = await database.db
      .insert(users)
      .values({ googleSub: `sub-${name}`, email: `${name}@example.test`, name })
      .returning({ id: users.id });
    const actor = { userId: row.id };
    const collection = await collections.createCollection(actor, { name: 'Dom' });
    return { actor, collectionId: collection.id };
  }

  const save = async (catalog: Catalog, body: CreateItemRequest): Promise<Item> => {
    const { actor, collectionId } = await owner();
    return catalog.createItem(actor, collectionId, CreateItem.parse(body));
  };

  /** The creators credited on the item, as stored, with their source IDs. */
  const storedCreators = async (item: Item) =>
    database.db
      .select({
        id: creators.id,
        name: creators.name,
        sortName: creators.sortName,
        openlibraryAuthorKey: creators.openlibraryAuthorKey,
        discogsArtistId: creators.discogsArtistId,
        musicbrainzArtistId: creators.musicbrainzArtistId,
      })
      .from(creators)
      .where(
        inArray(
          creators.id,
          item.credits.map(({ creator }) => creator.id),
        ),
      );

  /** A creator that already exists, written as an earlier save would have. */
  async function existingCreator(values: Omit<typeof creators.$inferInsert, 'searchText'>) {
    const [row] = await database.db
      .insert(creators)
      .values({ ...values, searchText: creatorSearchText(values.name, values.sortName ?? null) })
      .returning({ id: creators.id });
    return row.id;
  }

  describe('source IDs', () => {
    it("stores the ref's own ID and the candidate's extra IDs, never its field values", async () => {
      const candidate = fakeBook(
        {
          ref: 'openlibrary:OL1001M',
          title: 'Dune',
          externalIds: { openLibrary: { editionId: 'OL1001M', workId: 'OL2002W' } },
        },
        { publisher: 'Ace Books', year: 2005, isbn13: '9780441013593' },
      );
      const catalog = catalogWith({ openlibrary: [{ candidate }] });

      const item = await save(catalog, {
        itemType: 'book',
        title: 'Diuna',
        ownershipStatus: 'owned',
        book: { year: 2020 },
        fromCandidate: 'openlibrary:OL1001M',
      });

      expect(item.title).toBe('Diuna');
      expect(item).toMatchObject({ book: { publisher: null, year: 2020, isbn13: null } });
      expect(item.externalIds).toEqual({
        openLibrary: { editionId: 'OL1001M', workId: 'OL2002W' },
      });
    });

    it('stores the BN record id', async () => {
      const candidate = fakeBook({ ref: 'bn:b0000001', title: 'Bieguni' });

      const item = await save(catalogWith({ bn: [{ candidate }] }), {
        itemType: 'book',
        title: 'Bieguni',
        ownershipStatus: 'owned',
        book: {},
        fromCandidate: 'bn:b0000001',
      });

      expect(item.externalIds).toEqual({ bn: { recordId: 'b0000001' } });
    });

    it("saves with the ref's own ID only when the candidate can't be read again", async () => {
      // Discogs fails in `catalogWith`.
      const item = await save(catalogWith({}), {
        itemType: 'vinyl',
        title: 'Astigmatic',
        ownershipStatus: 'owned',
        vinyl: {},
        credits: [
          asCredit({
            name: 'Komeda Nieczytelny',
            sortName: null,
            role: 'artist',
            sourceKey: '777',
          }),
        ],
        fromCandidate: 'discogs:249504',
      });

      expect(item.externalIds).toEqual({ discogs: { releaseId: 249504, masterId: null } });
      const [creator] = await storedCreators(item);
      expect(creator).toMatchObject({ name: 'Komeda Nieczytelny', discogsArtistId: null });
    });

    it.each([
      ['a source of the other item type', 'bn:b1'],
      ['an ID its column can not hold', 'musicbrainz:not-a-uuid'],
    ])('refuses %s', async (_, ref) => {
      await expect(
        save(catalogWith({}), {
          itemType: 'vinyl',
          title: 'Astigmatic',
          ownershipStatus: 'owned',
          vinyl: {},
          fromCandidate: ref,
        }),
      ).rejects.toEqual(new ValidationFailed('common.invalid', { field: 'fromCandidate' }));
    });
  });

  describe('candidate creators', () => {
    const MB_RELEASE = '3b7a2c1e-5d4f-4e8a-9c6b-1f2e3d4c5b6a';

    /** Saves a record from a MusicBrainz candidate crediting `credited`. */
    async function saveCrediting(credited: CandidateCreator[], sent = credited) {
      const candidate = fakeVinyl({
        ref: `musicbrainz:${MB_RELEASE}`,
        title: 'Nowe sytuacje',
        creators: credited,
      });
      return save(catalogWith({ musicbrainz: [{ candidate }] }), {
        itemType: 'vinyl',
        title: 'Nowe sytuacje',
        ownershipStatus: 'owned',
        vinyl: {},
        credits: sent.map(asCredit),
        fromCandidate: `musicbrainz:${MB_RELEASE}`,
      });
    }

    const artist = (name: string, sourceKey: string | null): CandidateCreator => ({
      name,
      sortName: null,
      role: 'artist',
      sourceKey,
    });

    it('matches by source ID first, whatever the name', async () => {
      const mbid = 'a1a1a1a1-0000-4000-8000-000000000001';
      const id = await existingCreator({ name: 'Republika (zespół)', musicbrainzArtistId: mbid });

      const item = await saveCrediting([artist('Republika', mbid)]);

      expect(item.credits.map(({ creator }) => creator.id)).toEqual([id]);
    });

    it('matches the exact name, ignoring case and diacritics, against name or sort name', async () => {
      const byName = await existingCreator({ name: 'Łukasz Zębatka' });
      const bySortName = await existingCreator({ name: 'Anna Ćwierć', sortName: 'Ćwierć, Anna' });

      const item = await saveCrediting([
        artist('lukasz zebatka', null),
        artist('CWIERC, ANNA', null),
      ]);

      expect(item.credits.map(({ creator }) => creator.id)).toEqual([byName, bySortName]);
    });

    it('takes the oldest of several name matches, and adds the ID it lacks', async () => {
      const mbid = 'a1a1a1a1-0000-4000-8000-000000000002';
      const oldest = await existingCreator({ name: 'Bliźniak Starszy' });
      await existingCreator({ name: 'Bliźniak Starszy' });

      const item = await saveCrediting([artist('Bliźniak Starszy', mbid)]);

      expect(item.credits[0].creator.id).toBe(oldest);
      const [stored] = await storedCreators(item);
      expect(stored.musicbrainzArtistId).toBe(mbid);
    });

    it('creates a new creator when the name match has another ID from the same source', async () => {
      const theirs = 'a1a1a1a1-0000-4000-8000-000000000003';
      const ours = 'a1a1a1a1-0000-4000-8000-000000000004';
      const namesake = await existingCreator({
        name: 'Imiennik Konfliktowy',
        musicbrainzArtistId: theirs,
      });

      const item = await saveCrediting([artist('Imiennik Konfliktowy', ours)]);

      const [stored] = await storedCreators(item);
      expect(stored.id).not.toBe(namesake);
      expect(stored).toMatchObject({ name: 'Imiennik Konfliktowy', musicbrainzArtistId: ours });
    });

    it('creates an unknown creator silently, with its sort name and ID', async () => {
      const mbid = 'a1a1a1a1-0000-4000-8000-000000000005';

      const item = await saveCrediting([
        { ...artist('The Nowi Zupełnie', mbid), sortName: 'Nowi Zupełnie' },
      ]);

      const [stored] = await storedCreators(item);
      expect(stored).toMatchObject({
        name: 'The Nowi Zupełnie',
        sortName: 'Nowi Zupełnie',
        musicbrainzArtistId: mbid,
      });
    });

    it("never trusts a source key the candidate doesn't carry", async () => {
      const forged = 'a1a1a1a1-0000-4000-8000-000000000006';
      const victim = await existingCreator({ name: 'Ktoś Inny', musicbrainzArtistId: forged });

      const item = await saveCrediting(
        [artist('Podrobiony Wykonawca', null)],
        [artist('Podrobiony Wykonawca', forged)],
      );

      const [stored] = await storedCreators(item);
      expect(stored.id).not.toBe(victim);
      expect(stored).toMatchObject({ name: 'Podrobiony Wykonawca', musicbrainzArtistId: null });
    });

    it('refuses two candidate credits that resolve to one creator, saving nothing', async () => {
      const id = await existingCreator({ name: 'Podwójny Wykonawca' });

      await expect(
        saveCrediting([artist('Podwójny Wykonawca', null), artist('podwojny wykonawca', null)]),
      ).rejects.toEqual(
        new ValidationFailed('item.creatorCreditedTwice', { field: 'credits', creatorId: id }),
      );
      const [row] = await database.db.select().from(creators).where(eq(creators.id, id));
      expect(row.name).toBe('Podwójny Wykonawca');
    });
  });
});
