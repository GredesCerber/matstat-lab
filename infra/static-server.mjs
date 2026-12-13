#!/usr/bin/env node
// #234: a plain, dependency-free static file server for the built web app (web/dist).
//
// Usage: node infra/static-server.mjs <dir> <port> [host]
//   host defaults to 127.0.0.1. The CI static-preview workflow serves web/dist with it and runs the smoke spec
//   against it (infra/playwright.static.config.mts), so the artifact is checked the way a downloader would open it.
//
// Behaviour, on purpose kept minimal:
// - GET and HEAD only (405 otherwise); `/` and any directory path serve that directory's index.html.
// - Correct Content-Type for the file kinds the build emits (see MIME_TYPES); unknown kinds go out as
//   application/octet-stream.
// - Anything missing is a plain 404. No SPA rewrite: the app routes by the URL hash, so every page is `/`.
// - Paths that escape <dir> (`..`, encoded or not, or a symlink pointing outside) are refused with 403.
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
};

export const mimeTypeOf = (file) => MIME_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';

const inside = (root, path) => {
  const rel = relative(root, path);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel));
};

/**
 * Map a request URL to a file under `root` (an absolute, real path).
 * Returns { status: 200, file } or { status: 400 | 403 | 404 }.
 */
export async function resolveRequest(root, url) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  } catch {
    return { status: 400 };
  }
  // A NUL byte or a backslash (a Windows separator) has no business in a URL path of a static build.
  if (pathname.includes('\0') || pathname.includes('\\')) return { status: 400 };
  // Check the raw segments too: URL parsing already folds `/a/../b`, but a decoded `%2e%2e` survives it.
  if (pathname.split('/').includes('..')) return { status: 403 };
  let path = resolve(root, '.' + pathname);
  if (!inside(root, path)) return { status: 403 };
  try {
    let info = await stat(path);
    if (info.isDirectory()) {
      path = join(path, 'index.html');
      info = await stat(path);
    }
    if (!info.isFile()) return { status: 404 };
    // A symlink inside the directory may point outside it.
    if (!inside(root, await realpath(path))) return { status: 403 };
    return { status: 200, file: path, size: info.size };
  } catch {
    return { status: 404 };
  }
}

/** Create (but do not start) a server for `dir`. */
export async function createStaticServer(dir) {
  const root = await realpath(resolve(dir));
  if (!(await stat(root)).isDirectory()) throw new Error(`not a directory: ${dir}`);
  return createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed\n');
      return;
    }
    const found = await resolveRequest(root, req.url ?? '/');
    if (found.status !== 200) {
      const text = { 400: 'Bad Request', 403: 'Forbidden', 404: 'Not Found' }[found.status];
      res.writeHead(found.status, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`${text}\n`);
      return;
    }
    res.writeHead(200, {
      'Content-Type': mimeTypeOf(found.file),
      'Content-Length': found.size,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = createReadStream(found.file);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  });
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const [dir, portText, host = '127.0.0.1'] = process.argv.slice(2);
  const port = Number(portText);
  if (!dir || !Number.isInteger(port) || port < 0 || port > 65535) {
    console.error('usage: node infra/static-server.mjs <dir> <port> [host]');
    process.exit(2);
  }
  try {
    const server = await createStaticServer(dir);
    server.listen(port, host, () => {
      const { port: actual } = server.address();
      console.log(`serving ${resolve(dir)} at http://${host}:${actual}/`);
    });
    const stop = () => server.close(() => process.exit(0));
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  } catch (error) {
    console.error(`static-server: ${error.message}`);
    process.exit(1);
  }
}
