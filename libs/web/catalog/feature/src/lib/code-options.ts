/** A code with its Polish name, for the searchable language and country fields. */
export interface CodeOption {
  readonly code: string;
  readonly name: string;
}

/** ISO 639-1 language codes (the deprecated `in`, `iw`, `ji`, `jw`, `mo`, `sh` and `bh` left out). */
const LANGUAGE_CODES =
  'aa ab ae af ak am an ar as av ay az ba be bg bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zu';

/**
 * ISO 3166-1 alpha-2 country codes, plus the former countries records were pressed in: the
 * Soviet Union (`SU`), Yugoslavia (`YU`), East Germany (`DD`) and Czechoslovakia (`CS`), and
 * Kosovo (`XK`).
 */
const COUNTRY_CODES =
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CS CU CV CW CX CY CZ DD DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SU SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT YU ZA ZM ZW';

const polish = new Intl.Collator('pl');

/**
 * The former countries by name: `Intl.DisplayNames` reads their codes as aliases of today's
 * countries (`SU` as Rosja, `YU` and `CS` as Serbia, `DD` as Niemcy).
 */
const FORMER_COUNTRIES: Readonly<Record<string, string>> = {
  SU: 'Związek Radziecki',
  YU: 'Jugosławia',
  DD: 'Niemiecka Republika Demokratyczna',
  CS: 'Czechosłowacja',
};

/**
 * The codes with their Polish names from `Intl.DisplayNames`, or from `names` where given, in
 * Polish alphabetical order.
 */
function optionsOf(
  codes: string,
  type: 'language' | 'region',
  names: Readonly<Record<string, string>> = {},
): readonly CodeOption[] {
  const displayNames = new Intl.DisplayNames('pl', { type, fallback: 'code' });
  return codes
    .split(' ')
    .map((code) => ({ code, name: names[code] ?? displayNames.of(code) ?? code }))
    .sort((a, b) => polish.compare(a.name, b.name));
}

export const LANGUAGE_OPTIONS = optionsOf(LANGUAGE_CODES, 'language');
export const COUNTRY_OPTIONS = optionsOf(COUNTRY_CODES, 'region', FORMER_COUNTRIES);

/** The Polish name of a stored code, or the code itself when it is unknown. */
export const codeName = (options: readonly CodeOption[], code: string | null): string =>
  options.find((option) => option.code === code)?.name ?? code ?? '';

/** Lowercase without diacritics, so "lodz" finds "Łódź". */
export const fold = (text: string): string =>
  text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l');

/**
 * The options whose name contains the query (case and diacritics ignored), prefix matches first.
 * Serves any named option: countries, languages, genres.
 */
export function matchingOptions<T extends { readonly name: string }>(
  options: readonly T[],
  query: string,
): readonly T[] {
  const folded = fold(query.trim());
  if (!folded) return options;
  const matches = options.filter((option) => fold(option.name).includes(folded));
  return [
    ...matches.filter((option) => fold(option.name).startsWith(folded)),
    ...matches.filter((option) => !fold(option.name).startsWith(folded)),
  ];
}
