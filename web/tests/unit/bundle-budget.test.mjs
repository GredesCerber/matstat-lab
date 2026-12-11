// #281: the production entry chunk stays under budget, and the modules that load on demand (KaTeX, the lecture scripts and
// the Russian dictionaries) are not part of it. `npm test` runs before `web-build` in the check, so this builds on its own.
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { constants, setPriority, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const webDir = fileURLToPath(new URL('../../', import.meta.url));
const BUDGET = 900 * 1024;
let out;
let entry;
let chunks;

before(async () => {
  // node --test runs the test files side by side, and some kernel tests time their own runs (e.g. "under 500 ms"):
  // the build yields the CPU to them. The priority is this test file's process (and the build tools it starts) only.
  try { setPriority(constants.priority.PRIORITY_LOW); } catch { /* not permitted here: build at normal priority */ }
  out = mkdtempSync(join(tmpdir(), 'statum-bundle-'));
  await build({ root: webDir, logLevel: 'warn', build: { outDir: out, emptyOutDir: true, reportCompressedSize: false } });
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  const src = /<script[^>]*type="module"[^>]*src="([^"]+)"/.exec(html)?.[1];
  assert.ok(src, 'index.html loads an entry module');
  entry = join(out, src.replace(/^.*?assets\//, 'assets/'));
  chunks = readdirSync(join(out, 'assets')).filter((f) => f.endsWith('.js')).map((f) => join(out, 'assets', f));
}, { timeout: 600_000 });

after(() => { if (out) rmSync(out, { recursive: true, force: true }); });

const text = (file) => readFileSync(file, 'utf8');

test('the entry chunk is at most 900 KB', () => {
  const size = readFileSync(entry).length;
  assert.ok(size <= BUDGET, `entry is ${(size / 1024).toFixed(1)} KB, budget ${BUDGET / 1024} KB`);
});

test('the entry chunk holds none of the lazily loaded modules', () => {
  const entryText = text(entry);
  const others = chunks.filter((f) => f !== entry);
  const markers = {
    'KaTeX': 'KaTeX parse error',
    'a lecture script': 'The theory grew out of games of chance',
    'a Russian kernel dictionary': 'Добавьте отрезок, на котором задана плотность',
    'a Russian lecture dictionary': 'Теория вероятностей — наука, изучающая закономерности массовых случайных событий',
    'the Russian scientists': 'Блез Паскаль',
  };
  for (const [what, marker] of Object.entries(markers)) {
    assert.ok(!entryText.includes(marker), `${what} is in the entry chunk`);
    assert.ok(others.some((f) => text(f).includes(marker)), `${what} is in no chunk at all: the marker is stale`);
  }
});
