import type { LookupSource } from '@shelvio/shared/contracts';

/*
 * Genre suggestions (map ticket 06): the genres a source gives a record, mapped onto Shelvio's
 * genre slugs by in-code tables, one per source. Source genre names never leave this module: a
 * full candidate carries only the slugs, and what no table knows is dropped and logged, so the
 * tables can grow. The slugs are those the `genres` migration seeds.
 */

/** The book genres' slugs (migration `0005_catalog_genres`). */
type BookGenre =
  | 'literary-fiction'
  | 'contemporary-fiction'
  | 'romance'
  | 'crime-thriller'
  | 'science-fiction'
  | 'fantasy'
  | 'horror'
  | 'historical-fiction'
  | 'poetry'
  | 'drama'
  | 'comics'
  | 'children'
  | 'young-adult'
  | 'reportage'
  | 'biography'
  | 'essays'
  | 'history'
  | 'popular-science'
  | 'philosophy'
  | 'religion'
  | 'psychology'
  | 'society-politics'
  | 'business-economics'
  | 'self-help'
  | 'cooking'
  | 'travel'
  | 'art'
  | 'music';

/** The vinyl genres' slugs (migration `0005_catalog_genres`). */
type VinylGenre =
  | 'rock'
  | 'metal'
  | 'punk'
  | 'pop'
  | 'jazz'
  | 'blues'
  | 'funk-soul'
  | 'hip-hop'
  | 'electronic'
  | 'classical'
  | 'folk'
  | 'world'
  | 'country'
  | 'reggae'
  | 'latin'
  | 'stage-screen'
  | 'childrens'
  | 'brass-military'
  | 'spoken-word';

/**
 * The genres a source gives a record, as it names them, which an adapter hands over with the
 * full candidate: Discogs' `genres` and `styles`, MusicBrainz's `genres`, Open Library's
 * `subjects` (later BN's genre/form terms and e-ISBN's Thema codes).
 */
export interface GenreHints {
  /** Discogs' broad genres ("Rock"), MusicBrainz's genres ("heavy metal"). */
  readonly genres?: readonly string[];
  /** Discogs' styles ("Heavy Metal"), which only split its broad genres. */
  readonly styles?: readonly string[];
  /** Free-text subjects (Open Library's "Science fiction"). */
  readonly subjects?: readonly string[];
}

/** What a table made of a record's hints: Shelvio slugs, and the hints it doesn't know. */
interface GenreSuggestion {
  readonly slugs: readonly string[];
  readonly unmatched: readonly string[];
}

/** One source's table. */
type GenreTable = (hints: GenreHints) => GenreSuggestion;

/** One broad Discogs genre: its slug, and the styles that split it. */
interface DiscogsGenre {
  readonly slug: VinylGenre;
  /** Styles that decide a narrower genre, which replaces the broad one. */
  readonly deciding?: Readonly<Record<string, VinylGenre>>;
  /** Styles that keep the broad genre beside a deciding one (Hard Rock beside Heavy Metal). */
  readonly keeping?: readonly string[];
}

const METAL_STYLES = [
  'Heavy Metal',
  'Thrash',
  'Speed Metal',
  'Death Metal',
  'Black Metal',
  'Doom Metal',
  'Power Metal',
  'Progressive Metal',
  'Symphonic Metal',
  'Gothic Metal',
  'Folk Metal',
  'Viking Metal',
  'Sludge Metal',
  'Nu Metal',
  'Funk Metal',
  'Industrial Metal',
  'Groove Metal',
  'Metalcore',
  'Deathcore',
  'Grindcore',
  'Goregrind',
  'Stoner Metal',
] as const;

const PUNK_STYLES = ['Punk', 'Hardcore', 'Oi', 'Pop Punk', 'Crust', 'Street Punk'] as const;

const WORLD_STYLES = [
  'African',
  'Afrobeat',
  'Highlife',
  'Soukous',
  'Mbalax',
  'Raï',
  'Celtic',
  'Flamenco',
  'Fado',
  'Klezmer',
  'Balkan',
  'Gypsy Jazz',
  'Hindustani',
  'Carnatic',
  'Indian Classical',
  'Gamelan',
  'Pacific',
  'Polynesian',
  'Nordic',
  'Andalusian Classical',
  'Arabic',
  'Persian Classical',
  'Turkish Classical',
  'Chinese Classical',
  'Japanese Classical',
] as const;

const slugsFor = <Slug extends VinylGenre>(styles: readonly string[], slug: Slug) =>
  Object.fromEntries(styles.map((style) => [style, slug])) as Record<string, Slug>;

/**
 * Discogs' 15 genres. Rock splits into metal and punk, "Folk, World, & Country" into world and
 * country; without a deciding style the broad genre stands (`folk` for "Folk, World, &
 * Country").
 */
const DISCOGS_GENRES: Readonly<Record<string, DiscogsGenre>> = {
  Rock: {
    slug: 'rock',
    deciding: { ...slugsFor(METAL_STYLES, 'metal'), ...slugsFor(PUNK_STYLES, 'punk') },
    keeping: [
      'Hard Rock',
      'Rock & Roll',
      'Classic Rock',
      'Alternative Rock',
      'Indie Rock',
      'Psychedelic Rock',
      'Prog Rock',
      'Art Rock',
      'Blues Rock',
      'Garage Rock',
      'Pop Rock',
      'Glam',
      'Grunge',
      'Stoner Rock',
      'Southern Rock',
      'Arena Rock',
      'Folk Rock',
      'Krautrock',
      'Post Rock',
    ],
  },
  'Folk, World, & Country': {
    slug: 'folk',
    deciding: {
      ...slugsFor(WORLD_STYLES, 'world'),
      ...slugsFor(['Country', 'Bluegrass'], 'country'),
    },
    keeping: ['Folk', 'Folk Rock'],
  },
  Pop: { slug: 'pop' },
  Jazz: { slug: 'jazz' },
  Blues: { slug: 'blues' },
  'Funk / Soul': { slug: 'funk-soul' },
  'Hip Hop': { slug: 'hip-hop' },
  Electronic: { slug: 'electronic' },
  Classical: { slug: 'classical' },
  Reggae: { slug: 'reggae' },
  Latin: { slug: 'latin' },
  'Stage & Screen': { slug: 'stage-screen' },
  "Children's": { slug: 'childrens' },
  'Brass & Military': { slug: 'brass-military' },
  'Non-Music': { slug: 'spoken-word' },
};

/** Discogs: each genre by name, split by the release's styles (styles alone suggest nothing). */
const discogs: GenreTable = ({ genres = [], styles = [] }) => {
  const known = genres.map((name) => DISCOGS_GENRES[name]).filter((genre) => !!genre);
  return {
    slugs: known.flatMap(({ slug, deciding = {}, keeping = [] }) => {
      const decided = styles.map((style) => deciding[style]).filter((narrow) => !!narrow);
      if (!decided.length) return [slug];
      return styles.some((style) => keeping.includes(style)) ? [...decided, slug] : decided;
    }),
    unmatched: genres.filter((name) => !DISCOGS_GENRES[name]),
  };
};

/** MusicBrainz genres (lowercase, as it names them), each onto one slug. */
const MUSICBRAINZ_GENRES: Readonly<Record<string, VinylGenre>> = {
  rock: 'rock',
  'hard rock': 'rock',
  'alternative rock': 'rock',
  'indie rock': 'rock',
  'progressive rock': 'rock',
  'psychedelic rock': 'rock',
  'new wave': 'rock',
  metal: 'metal',
  'heavy metal': 'metal',
  'thrash metal': 'metal',
  'death metal': 'metal',
  'black metal': 'metal',
  'doom metal': 'metal',
  punk: 'punk',
  'punk rock': 'punk',
  'post-punk': 'punk',
  hardcore: 'punk',
  pop: 'pop',
  'synth-pop': 'pop',
  jazz: 'jazz',
  'free jazz': 'jazz',
  'hard bop': 'jazz',
  blues: 'blues',
  soul: 'funk-soul',
  funk: 'funk-soul',
  'rhythm and blues': 'funk-soul',
  'hip hop': 'hip-hop',
  rap: 'hip-hop',
  electronic: 'electronic',
  techno: 'electronic',
  house: 'electronic',
  ambient: 'electronic',
  classical: 'classical',
  opera: 'classical',
  folk: 'folk',
  'world music': 'world',
  country: 'country',
  bluegrass: 'country',
  reggae: 'reggae',
  latin: 'latin',
  soundtrack: 'stage-screen',
  'film score': 'stage-screen',
  'show tunes': 'stage-screen',
  "children's music": 'childrens',
  'spoken word': 'spoken-word',
};

const musicbrainz: GenreTable = ({ genres = [] }) => {
  const read = genres.map((name) => ({ name, slug: MUSICBRAINZ_GENRES[name.toLowerCase()] }));
  return {
    slugs: read.flatMap(({ slug }) => (slug ? [slug] : [])),
    unmatched: read.filter(({ slug }) => !slug).map(({ name }) => name),
  };
};

/** Lowercase, without diacritics, punctuation as spaces: how keyword rules read free text. */
const normalise = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ł/g, 'l')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/**
 * Keyword rules over normalised free text: a subject gets every slug one of whose keywords it
 * holds as whole words ("science fiction"), or, for a stem ending in `*`, as the start of a word
 * ("fantast*" in "fantastyka"), so "musical" is not "music" nor "dramatic" "drama".
 */
const BOOK_KEYWORDS: readonly (readonly [BookGenre, readonly string[]])[] = [
  ['science-fiction', ['science fiction', 'sci fi', 'fantastyka naukowa']],
  ['fantasy', ['fantasy', 'fantast*']],
  ['crime-thriller', ['detective', 'mystery', 'crime', 'thriller', 'suspense', 'kryminal*']],
  ['horror', ['horror', 'ghost stories']],
  ['romance', ['romance', 'love stories', 'romans*']],
  ['historical-fiction', ['historical fiction', 'fiction historical', 'powiesc historyczna']],
  ['poetry', ['poetry', 'poems', 'poezj*', 'wiersz*']],
  ['drama', ['drama', 'plays', 'dramat', 'dramaty']],
  ['comics', ['comics', 'comic books strips etc', 'graphic novels', 'manga', 'komiks*']],
  ['children', ['juvenile fiction', 'children s fiction', 'picture books', 'dla dzieci']],
  ['young-adult', ['young adult fiction', 'dla mlodziezy']],
  ['reportage', ['reportage', 'reportaz*', 'journalism']],
  ['biography', ['biography', 'autobiography', 'memoirs', 'biografi*', 'wspomnieni*']],
  ['essays', ['essays', 'eseje', 'eseist*']],
  ['history', ['history', 'historia', 'historii']],
  ['popular-science', ['popular science', 'popular works', 'popularnonauk*']],
  ['philosophy', ['philosophy', 'filozofi*']],
  ['religion', ['religion', 'religi*', 'christianity', 'spirituality', 'theology']],
  ['psychology', ['psychology', 'psycholog*']],
  ['society-politics', ['politics', 'political science', 'sociology', 'polityk*', 'socjolog*']],
  ['business-economics', ['business', 'economics', 'management', 'ekonomi*', 'biznes*']],
  ['self-help', ['self help', 'poradnik*', 'rozwoj osobisty']],
  ['cooking', ['cooking', 'cookery', 'recipes', 'kulinar*', 'przepisy']],
  ['travel', ['travel', 'voyages and travels', 'podroz*']],
  ['art', ['art history', 'painting', 'sztuka', 'malarstw*']],
  ['music', ['music', 'muzyka']],
];

const keywordPattern = (keyword: string) =>
  keyword.endsWith('*')
    ? new RegExp(`(^| )${keyword.slice(0, -1)}`)
    : new RegExp(`(^| )${keyword}( |$)`);

const BOOK_RULES = BOOK_KEYWORDS.map(
  ([slug, keywords]) => [slug, keywords.map(keywordPattern)] as const,
);

const slugsOfText = (text: string): readonly BookGenre[] => {
  const normalised = normalise(text);
  return BOOK_RULES.filter(([, patterns]) =>
    patterns.some((pattern) => pattern.test(normalised)),
  ).map(([slug]) => slug);
};

/** Open Library subjects, by keyword rules. */
const openlibrary: GenreTable = ({ subjects = [] }) => {
  const read = subjects.map((subject) => ({ subject, slugs: slugsOfText(subject) }));
  return {
    slugs: read.flatMap(({ slugs }) => slugs),
    unmatched: read.filter(({ slugs }) => !slugs.length).map(({ subject }) => subject),
  };
};

/** The table of a source without rules yet (BN and e-ISBN gain theirs with their adapters). */
const unmapped: GenreTable = ({ genres = [], styles = [], subjects = [] }) => ({
  slugs: [],
  unmatched: [...genres, ...styles, ...subjects],
});

const TABLES: { readonly [Source in LookupSource]: GenreTable } = {
  bn: unmapped,
  eisbn: unmapped,
  openlibrary,
  discogs,
  musicbrainz,
};

/**
 * The Shelvio genre slugs `source`'s hints suggest, each once, in the order first suggested, and
 * the hints no table knows, which are only for the logs.
 */
export function suggestGenres(source: LookupSource, hints: GenreHints): GenreSuggestion {
  const { slugs, unmatched } = TABLES[source](hints);
  return { slugs: [...new Set(slugs)], unmatched: [...new Set(unmatched)] };
}
