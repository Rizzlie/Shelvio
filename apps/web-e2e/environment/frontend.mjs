import { createServer, request as proxyRequest } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
};

/**
 * The built web app and the API on one origin, as in production: `/api/*` is proxied to the API,
 * files are served from `root`, and any other path without an extension gets `index.html` so the
 * Angular router handles it.
 */
export function createFrontend(root, apiOrigin) {
  const directory = resolve(root);
  const api = new URL(apiOrigin);
  return createServer(async (request, response) => {
    if (request.url === '/api' || request.url.startsWith('/api/')) {
      const upstream = proxyRequest(
        new URL(request.url, api),
        { method: request.method, headers: { ...request.headers, host: api.host } },
        (reply) => {
          response.writeHead(reply.statusCode, reply.headers);
          reply.pipe(response);
        },
      );
      upstream.on('error', () => {
        if (!response.headersSent) response.writeHead(502);
        response.end();
      });
      request.pipe(upstream);
      return;
    }
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
      const file = resolve(directory, `.${pathname}`);
      if (file !== directory && !file.startsWith(`${directory}${sep}`)) {
        response.writeHead(403).end();
        return;
      }
      const target = extname(pathname) ? file : resolve(directory, 'index.html');
      const body = await readFile(target);
      response.writeHead(200, {
        'content-type': CONTENT_TYPES[extname(target)] ?? 'application/octet-stream',
        'cache-control': 'no-store',
      });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
}
