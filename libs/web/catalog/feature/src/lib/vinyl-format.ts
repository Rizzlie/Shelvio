import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { VinylDetails } from '@shelvio/shared/contracts';
import { RELEASE_KIND_KEYS, VINYL_SIZE_TEXT, VINYL_SPEED_TEXT } from './labels';

/** One piece of the format line: text shown as it is, or a key in the `catalog` scope. */
export type FormatPart =
  | { readonly text: string; readonly key?: never }
  | { readonly key: string; readonly params?: Record<string, unknown>; readonly text?: never };

/**
 * The single vinyl format line of the item page, in pieces joined by ", ":
 * "1 × 12″, 33⅓ RPM, album, reedycja, 180 g, gatefold". Empty values are left out; the format
 * notes come last, as typed.
 */
export function vinylFormatParts(vinyl: VinylDetails): readonly FormatPart[] {
  const { discCount, size, speed, releaseKind, reissue, formatNotes } = vinyl;
  const discs: FormatPart | undefined = size
    ? { text: discCount ? `${discCount} × ${VINYL_SIZE_TEXT[size]}` : VINYL_SIZE_TEXT[size] }
    : discCount
      ? { key: marker('values.discCount', undefined, 'catalog'), params: { count: discCount } }
      : undefined;
  return [
    discs,
    speed && { text: `${VINYL_SPEED_TEXT[speed]} RPM` },
    releaseKind && { key: RELEASE_KIND_KEYS[releaseKind] },
    reissue && { key: marker('values.reissue', undefined, 'catalog') },
    formatNotes && { text: formatNotes },
  ].filter((part): part is FormatPart => !!part);
}
