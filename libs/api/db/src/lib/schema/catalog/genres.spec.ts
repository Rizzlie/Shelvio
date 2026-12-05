import { asc } from 'drizzle-orm';
import { useTestDatabase } from '../../../testing/test-database';
import { genres } from './genres';

describe('the genres seeded by the migrations', () => {
  const database = useTestDatabase();

  const listOf = async (itemType: 'book' | 'vinyl') =>
    (await database.db.select().from(genres).orderBy(asc(genres.sortOrder))).filter(
      (genre) => genre.itemType === itemType,
    );

  it('are the 20 vinyl genres of map ticket 06, in order, none retired', async () => {
    const vinyl = await listOf('vinyl');

    expect(vinyl).toHaveLength(20);
    expect(vinyl.map(({ sortOrder }) => sortOrder)).toEqual(vinyl.map((_, index) => index + 1));
    expect(vinyl[0]).toMatchObject({ slug: 'rock', namePl: 'Rock', retired: false });
    expect(vinyl[19]).toMatchObject({
      slug: 'sung-poetry',
      namePl: 'Poezja śpiewana i piosenka aktorska',
    });
    expect(vinyl.some(({ retired }) => retired)).toBe(false);
  });

  it('are the 28 book genres of map ticket 06, in order, none retired', async () => {
    const books = await listOf('book');

    expect(books).toHaveLength(28);
    expect(books.map(({ sortOrder }) => sortOrder)).toEqual(books.map((_, index) => index + 1));
    expect(books[0]).toMatchObject({ slug: 'literary-fiction', namePl: 'Literatura piękna' });
    expect(books[3]).toMatchObject({
      slug: 'crime-thriller',
      namePl: 'Kryminał, sensacja, thriller',
    });
    expect(books[27]).toMatchObject({ slug: 'music', namePl: 'Muzyka' });
    expect(books.some(({ retired }) => retired)).toBe(false);
  });
});
