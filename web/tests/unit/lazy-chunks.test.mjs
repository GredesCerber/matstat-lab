// #344: the station UI, the method preview and the lecture player load on demand (React.lazy), so no module of the scene
// imports them statically and they stay out of the initial chunk.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('../../src/app/', import.meta.url));
const files = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out);
    else if (/\.(tsx?|mjs)$/.test(name)) out.push(p);
  }
  return out;
};
const lazyModules = ['stations/kernel-station', 'method-preview', 'lectures/player'];

test('no module imports the station UI, the method preview or the lecture player statically', () => {
  const offenders = [];
  for (const f of files(app)) {
    const here = relative(app, f).split(sep).join('/');
    if (lazyModules.some((m) => here.startsWith(m + '.'))) continue;
    const text = readFileSync(f, 'utf8');
    for (const [, spec] of text.matchAll(/^\s*import\s+(?!type\b)[^'"]*?from\s+['"]([^'"]+)['"]/gm)) {
      const target = join(f, '..', spec).split(sep).join('/');
      if (lazyModules.some((m) => target.endsWith('/src/app/' + m) || target.endsWith('/src/app/' + m + '.tsx'))) offenders.push(`${here}: ${spec}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test('app.tsx loads them with React.lazy', () => {
  const text = readFileSync(join(app, 'app.tsx'), 'utf8');
  for (const m of lazyModules) assert.ok(text.includes(`lazy(() => import('./${m}')`), m);
});
