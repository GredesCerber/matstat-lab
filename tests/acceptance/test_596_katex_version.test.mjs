// #596: KaTeX below 0.18.2 lets existing prototype pollution bypass trust restrictions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const json = (p) => JSON.parse(readFileSync(join(repo, p), 'utf8'));

const atLeast = (version, floor) => {
  const a = version.split('.').map(Number);
  const b = floor.split('.').map(Number);
  const i = a.findIndex((n, k) => n !== b[k]);
  return i === -1 || a[i] > b[i];
};

function assertFixedKatex(dir) {
  const range = json(`${dir}/package.json`).dependencies.katex;
  assert.ok(atLeast(range.replace(/^[\^~]/, ''), '0.18.2'), `${dir}/package.json allows katex ${range}`);
  const resolved = Object.entries(json(`${dir}/package-lock.json`).packages).filter(([path]) => /(^|\/)node_modules\/katex$/.test(path));
  assert.ok(resolved.length > 0, `${dir}/package-lock.json resolves no katex`);
  for (const [path, { version }] of resolved) assert.ok(atLeast(version, '0.18.2'), `${dir}: ${path} is ${version}`);
}

test('AC1: web/ installs katex 0.18.2 or later', () => assertFixedKatex('web'));

test('AC2: spikes/visual-foundation/ installs katex 0.18.2 or later', () => assertFixedKatex('spikes/visual-foundation'));

// KaTeX 0.18 put a katex- prefix on these internal classes, so a selector with an old name no longer matches a formula.
const RENAMED = 'accent|base|fix|hbox|hdashline|hline|inner|newline|overlay|overline|root|rule|sizing|smash|sout|stretchy|strut|tag|thinbox|underline|vbox';
const OLD_SELECTOR = new RegExp(`\\.katex[\\w-]*[^{}'"\`\\n]*[ >+~]\\.(${RENAMED})(?![\\w-])`);

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (['node_modules', 'dist', 'test-results', 'playwright-report'].includes(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out);
    else if (/\.(css|m?js|tsx?)$/.test(name)) out.push(p);
  }
  return out;
}

test('AC3: no style or selector of the app targets a KaTeX class that 0.18 renamed', () => {
  const bad = ['web/src', 'web/tests']
    .flatMap((dir) => files(join(repo, dir)))
    .filter((p) => OLD_SELECTOR.test(readFileSync(p, 'utf8')))
    .map((p) => relative(repo, p));
  assert.deepEqual(bad, []);
});
