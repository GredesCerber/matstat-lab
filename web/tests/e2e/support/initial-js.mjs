// #94: measures the initial JS of a production build: every script that index.html loads up front (the entry module and
// its modulepreload links), each gzipped as a server would send it. Shared by the bundle-size node test
// (tests/unit/initial-js-budget.test.mjs) and the production e2e budget (tests/e2e/performance-budget.spec.mjs).
import { readFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { initialScripts } from './perf-budget.mjs';

/** The file in `distDir` that a root-relative or relative script path names; throws for one outside the build. */
export function distFile(distDir, src) {
  const pathname = decodeURIComponent(new URL(src, 'http://dist.invalid/').pathname);
  const file = resolve(distDir, `.${pathname}`);
  const within = relative(resolve(distDir), file);
  if (!within || within.startsWith('..') || isAbsolute(within)) throw new Error(`${src} is outside the build at ${distDir}`);
  return file;
}

/** `{ files: [{ src, rawBytes, gzipBytes }], initialJsGzipBytes }` for the build in `distDir`. */
export function measureInitialJs(distDir) {
  const html = readFileSync(join(distDir, 'index.html'), 'utf8');
  const scripts = initialScripts(html);
  if (!scripts.length) throw new Error(`${join(distDir, 'index.html')} loads no module script: nothing to measure`);
  const files = scripts.map((src) => {
    const data = readFileSync(distFile(distDir, src));
    return { src, rawBytes: data.length, gzipBytes: gzipSync(data).length };
  });
  return { files, initialJsGzipBytes: files.reduce((sum, f) => sum + f.gzipBytes, 0) };
}
