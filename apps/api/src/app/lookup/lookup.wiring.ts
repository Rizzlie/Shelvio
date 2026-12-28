import type { Clock } from '@shelvio/api/clock';
import type { Config } from '@shelvio/api/config';
import { fakeSources, type MetadataSource, type MetadataSources } from '@shelvio/api/lookup/domain';
import { LookupModule } from '@shelvio/api/lookup/feature';
import type { LookupSource } from '@shelvio/shared/contracts';
import { APP_CONFIG } from '../app-config';
import { CLOCK } from '../clock';
import { identityModule } from '../identity/identity.wiring';

/** Injection token for Metadata Lookup's {@link MetadataSources}. */
export const METADATA_SOURCES = Symbol('METADATA_SOURCES');

/**
 * A live source whose adapter isn't built yet (tickets 16–20): every call fails, so it reports
 * `failed` and searches show "Wyszukiwanie jest chwilowo niedostępne" rather than "not found".
 */
const notConnected = (source: LookupSource): MetadataSource => {
  const fail = async (): Promise<never> => {
    throw new Error(`The ${source} adapter is not connected yet`);
  };
  return { searchByCode: fail, searchByText: fail, getCandidate: fail, findCover: fail };
};

/** The live sources. Each adapter replaces its `notConnected` placeholder as it is built. */
const realSources = (): MetadataSources => ({
  bn: notConnected('bn'),
  eisbn: notConnected('eisbn'),
  openlibrary: notConnected('openlibrary'),
  discogs: notConnected('discogs'),
  musicbrainz: notConnected('musicbrainz'),
});

/** Which sources lookups ask, by `LOOKUP_SOURCES`: the live ones, or the scripted catalogue. */
const SOURCES = { real: realSources, fake: fakeSources } as const satisfies Record<
  Config['LOOKUP_SOURCES'],
  () => MetadataSources
>;

export const metadataSourcesProvider = {
  provide: METADATA_SOURCES,
  inject: [APP_CONFIG],
  useFactory: (config: Config): MetadataSources => SOURCES[config.LOOKUP_SOURCES](),
};

/** Metadata Lookup, wired to the chosen sources, behind Identity's session guard. */
export const lookupModule = LookupModule.forRootAsync({
  imports: [identityModule],
  inject: [METADATA_SOURCES, CLOCK],
  useFactory: (sources: MetadataSources, clock: Clock) => ({ sources, clock }),
});
