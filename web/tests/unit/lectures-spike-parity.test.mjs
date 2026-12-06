// #451: lecture scripts live only in web/; spikes/visual-foundation is a frozen archive.
// The parity test against the spike copy is gone: a lecture fix under web/ must not need a matching spike change.
// This check keeps the app self-contained: nothing in web/src may import or load anything from spikes/ (#228 AC2).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const src = join(fileURLToPath(new URL('../../', import.meta.url)), 'src');
function* files(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* files(p);
    else if (/\.(m?[jt]sx?|css|html|json)$/.test(e.name)) yield p;
  }
}
// import/export ... from '<spec>', import('<spec>'), require('<spec>'), new URL('<spec>', ...), CSS url(<spec>).
const loaders = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*|\bnew URL\s*\(\s*|\burl\s*\(\s*)(['"])([^'"]*spikes\/[^'"]*)\1/g;

test('the app does not import or load anything from spikes/', () => {
  const offenders = [];
  for (const f of files(src)) {
    const text = readFileSync(f, 'utf8');
    for (const m of text.matchAll(loaders)) offenders.push(`${f}: ${m[2]}`);
  }
  assert.deepEqual(offenders, []);
});
