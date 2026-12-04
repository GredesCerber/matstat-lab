// #228: the prototype and its kernels live in web/, which builds and tests without anything under spikes/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const web = join(repo, 'web');
const read = (p) => readFileSync(join(repo, p), 'utf8');

/** Every source file under a web/ directory (skipping installed packages and build output). */
function sources(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (['node_modules', 'dist', 'test-results', 'playwright-report'].includes(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) sources(p, out);
    else if (/\.(m?js|tsx?|html)$/.test(name)) out.push(p);
  }
  return out;
}

// import/export from, import(), import.meta.glob(), new URL(..., import.meta.url), <script src>
const SPEC = /(?:(?:from|import)\s*\(?\s*|import\.meta\.glob\(\s*|new URL\(\s*|src=)(['"`])([^'"`]+?)\1/g;

test('AC1: web/ has the scripts crew check runs (types, unit and kernel tests, build, e2e)', () => {
  const pkg = JSON.parse(read('web/package.json'));
  for (const s of ['test', 'build', 'e2e']) assert.ok(pkg.scripts?.[s], `web/package.json has no "${s}" script`);
  assert.ok(existsSync(join(web, 'package-lock.json')), 'npm ci needs web/package-lock.json');
  assert.ok(existsSync(join(web, 'tsconfig.json')), 'web-types needs web/tsconfig.json');
  assert.ok(existsSync(join(web, 'playwright.config.ts')), 'web-e2e needs web/playwright.config.ts');
  assert.match(pkg.scripts.test, /src\/app\/kernels/, 'the kernel tests run with the unit tests');
  const kernels = readdirSync(join(web, 'src/app/kernels')).filter((d) => existsSync(join(web, 'src/app/kernels', d, 'kernel.mjs')));
  assert.ok(kernels.length >= 10, `expected the lecture kernels under web/src/app/kernels, found ${kernels.length}`);
});

test('AC2: no module under web/ imports a path under spikes/ or outside web/', () => {
  const files = sources(web);
  assert.ok(files.length > 50, 'web/ holds the application sources');
  const bad = [];
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    for (const [, , spec] of text.matchAll(SPEC)) {
      if (/(^|\/)spikes\//.test(spec)) { bad.push(`${relative(repo, f)}: ${spec}`); continue; }
      if (!spec.startsWith('.')) continue;
      const fixed = spec.includes('*') ? spec.slice(0, spec.lastIndexOf('/', spec.indexOf('*')) + 1) : spec;
      const target = resolve(dirname(f), fixed.replace(/\$\{.*$/, ''));
      if (target !== web && !target.startsWith(web + sep)) bad.push(`${relative(repo, f)}: ${spec}`);
    }
  }
  assert.deepEqual(bad, [], 'these specifiers reach outside web/');
  assert.doesNotMatch(read('web/vite.config.ts'), /spikes|\.\.\//, 'vite.config.ts reads nothing outside web/');
});

test('AC2: web/index.html mounts the app through web/src/main.tsx', () => {
  assert.match(read('web/index.html'), /src="\/src\/main\.tsx"/);
  assert.match(read('web/src/main.tsx'), /from '\.\/app\/app'/);
});

test('AC3: a Playwright smoke test opens the home page and the Statistics orbit', () => {
  const spec = read('web/tests/e2e/smoke.spec.mjs');
  assert.match(spec, /#orbit\/statistics/);
  assert.match(spec, /console/);
  assert.match(read('web/playwright.config.ts'), /testDir:\s*'\.\/tests\/e2e'/);
});

test('AC4: the CI check job installs web/ and runs crew check, the same steps as locally', () => {
  const yml = read('.github/workflows/crew.yml');
  const job = yml.slice(yml.indexOf('\n  check:'), yml.indexOf('\n  sweep:'));
  assert.match(job, /npm --prefix "\$d" ci/, 'the check job installs web/ from its lock file');
  assert.match(job, /for d in web/);
  assert.match(job, /run: crew check --json/);
  const cfg = JSON.parse(read('crew.config.json'));
  const steps = JSON.stringify(cfg.checks ?? cfg);
  for (const s of ['web-types', 'web-test', 'acceptance', 'web-build']) assert.ok(steps.includes(s), `crew.config.json lists ${s}`);
});
