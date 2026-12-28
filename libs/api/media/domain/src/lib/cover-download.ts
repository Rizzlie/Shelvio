import { unlessAborted, withDeadline } from '@shelvio/api/clock';

/** How much a cover's download may take: one try, redirects included (map ticket 11). */
export const COVER_DOWNLOAD = {
  timeoutMs: 10_000,
  maxBytes: 10 * 1024 * 1024,
  maxRedirects: 5,
} as const;

/** Whether a cover may be fetched from a URL: Metadata Lookup's origins, wired by the app. */
export type IsCoverUrl = (url: string) => boolean;

/**
 * The file at `url`, fetched once within `COVER_DOWNLOAD`. `url` and every redirect must pass
 * `isCoverUrl` before they are requested, so a source can't send the server to another host
 * (SSRF). Throws an ordinary error when anything goes wrong: a cover is best effort.
 */
export const downloadCover = (url: string, isCoverUrl: IsCoverUrl): Promise<Uint8Array> =>
  withDeadline(COVER_DOWNLOAD.timeoutMs, (signal) =>
    unlessAborted(
      signal,
      request(url, { signal, isCoverUrl, redirectsLeft: COVER_DOWNLOAD.maxRedirects }).then(
        readCapped,
      ),
    ),
  );

interface RequestOptions {
  readonly signal: AbortSignal;
  readonly isCoverUrl: IsCoverUrl;
  readonly redirectsLeft: number;
}

/** The successful response at the end of the redirects, its body not read yet. */
async function request(url: string, options: RequestOptions): Promise<Response> {
  const { signal, isCoverUrl, redirectsLeft } = options;
  if (!isCoverUrl(url)) throw new Error(`Not a cover's URL: ${url}`);
  const response = await fetch(url, { redirect: 'manual', signal });
  if (response.ok) return response;

  await response.body?.cancel();
  const location = response.headers.get('location');
  if (response.status < 300 || response.status >= 400 || !location) {
    throw new Error(`Cover answered ${response.status}: ${url}`);
  }
  if (!redirectsLeft) throw new Error(`Too many redirects to a cover, the last from ${url}`);
  const target = new URL(location, url).href;
  return request(target, { ...options, redirectsLeft: redirectsLeft - 1 });
}

/** The body, given up as soon as it is over `maxBytes`, whatever its declared length. */
async function readCapped({ body }: Response): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  // Leaving the loop cancels the rest of the download.
  for await (const chunk of body ?? []) {
    size += chunk.byteLength;
    if (size > COVER_DOWNLOAD.maxBytes) throw new Error('Cover is too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
