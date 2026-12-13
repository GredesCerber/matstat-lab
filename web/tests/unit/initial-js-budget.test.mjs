// #94: the production build's initial JS (the entry module and its modulepreload links, gzipped) stays within the
// initial JS budget. It measures web/dist, the output of `npm run build`. `npm test` runs before the build in the
// check, so when web/dist is missing or older than the sources it is built here first (the same Vite build that
// `npm run build` runs after its type check): the budget always judges the current code, never a stale build.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { measureInitialJs } from '../e2e/support/initial-js.mjs';
import { BUDGETS, evaluateBudgets, formatFailures } from '../e2e/support/perf-budget.mjs';

const webDir = fileURLToPath(new URL('../../', import.meta.url));
const dist = join(webDir, 'dist');

/** The newest modification time among the inputs of the build. */
function newestInput() {
  let newest = 0;
  const visit = (path) => {
    const s = statSync(path);
    if (s.isDirectory()) for (const name of readdirSync(path)) visit(join(path, name));
    else newest = Math.max(newest, s.mtimeMs);
  };
  for (const input of ['src', 'public', 'index.html', 'vite.config.ts', 'package.json', 'package-lock.json']) {
    if (existsSync(join(webDir, input))) visit(join(webDir, input));
  }
  return newest;
}

let measured;
let rebuilt = false;
before(async () => {
  const html = join(dist, 'index.html');
  if (!existsSync(html) || statSync(html).mtimeMs < newestInput()) {
    rebuilt = true;
    await build({ root: webDir, logLevel: 'warn', build: { reportCompressedSize: false } });
  }
  measured = measureInitialJs(dist);
}, { timeout: 600_000 });

test('the production build loads at most 400 kB of initial JS (gzip)', (t) => {
  t.diagnostic(`${rebuilt ? 'built web/dist' : 'measured web/dist from npm run build'}: ${measured.initialJsGzipBytes} B gzip in `
    + measured.files.map((f) => `${f.src} (${f.rawBytes} B, ${f.gzipBytes} B gzip)`).join(', '));
  assert.ok(measured.files.length > 0, `${BUDGETS.initialJs.name}: no initial script found to measure`);
  const failures = evaluateBudgets({ initialJsGzipBytes: measured.initialJsGzipBytes });
  assert.deepEqual(failures.map((f) => f.message), [], formatFailures(failures));
});
