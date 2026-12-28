import { createServer } from 'node:http';
import sharp from 'sharp';

/** The cover that never comes: a connection held open, as from a source that hangs. */
const NEVER = '/never.jpg';

/** A book cover's shape, over the 1200 px of the `large` variant. */
const COVER = { width: 1000, height: 1500, channels: 3, background: '#7d3c98' };

/**
 * The metadata sources' cover servers, faked: any other `*.jpg` is one plain JPEG, `/never.jpg`
 * is never answered, and the rest is 404. The paths the fake sources give are `COVER_PATHS` in
 * the lookup domain library's `fake-catalogue.ts`.
 */
export async function createCovers() {
  const jpeg = await sharp({ create: COVER }).jpeg().toBuffer();
  return createServer(({ url }, response) => {
    if (url === NEVER) return;
    if (!url.endsWith('.jpg')) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-store' });
    response.end(jpeg);
  });
}
