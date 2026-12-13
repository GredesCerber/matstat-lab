// #268: a run is replayed exactly only by the kernel version it was recorded with. Each kernel's version is
// `meta.version` (1 when absent); this test keeps a fingerprint of every kernel's summary values (the numeric readouts
// of every station at its defaults and at each value of its choice parameters, seed 12345) and fails when they change
// while the version stays the same. Then raise `meta.version` in that kernel and refresh the fingerprints with
//   UPDATE_KERNEL_FINGERPRINTS=1 node --test tests/unit/kernel-version-268.test.mjs
// (the refresh refuses to change a fingerprint whose version was not raised).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { summarize } from '../../src/functional/research-data/run-file.mjs';
import { kernelVersion } from '../../src/app/stations/kernel-version.mjs';
import { choicesOf } from '../../src/app/stations/autoplay-math.mjs';

const kernels = fileURLToPath(new URL('../../src/app/kernels/', import.meta.url));
const fixture = fileURLToPath(new URL('./fixtures/kernel-fingerprints-268.json', import.meta.url));
const SEED = 12345;

async function fingerprint(kernel) {
  const stations = kernel.stations ? Object.keys(kernel.stations) : [undefined];
  const runs = [];
  for (const station of stations) {
    const declared = (station && kernel.stations[station].params) || kernel.meta.params;
    const defaults = Object.fromEntries(declared.map((p) => [p.key, p.default]));
    const texts = Object.fromEntries(((station && kernel.stations[station].texts) || []).map((p) => [p.key, p.default]));
    const variants = [defaults];
    for (const p of declared) for (const o of choicesOf(p)?.options ?? []) if (o.value !== p.default) variants.push({ ...defaults, [p.key]: o.value });
    for (const params of variants) {
      let summary;
      try {
        summary = summarize(kernel.run({ ...params, ...texts }, { seed: SEED, station }));
      } catch (e) {
        summary = { error: String(e?.message ?? e) };
      }
      const values = Object.fromEntries(Object.entries(summary).map(([k, v]) => [k, v && typeof v === 'object' ? [v.observed, v.theory] : v]));
      runs.push([station ?? '', params, values]);
    }
  }
  return createHash('sha256').update(JSON.stringify(runs)).digest('hex').slice(0, 16);
}

test('kernelVersion is the kernel id and its meta.version, 1 when absent', () => {
  assert.equal(kernelVersion({ meta: { id: 'k' } }), 'k@1');
  assert.equal(kernelVersion({ meta: { id: 'k', version: 3 } }), 'k@3');
  assert.equal(kernelVersion({ meta: { id: 'k', version: 0 } }), 'k@1');
});

test('every kernel whose readouts changed has a new version', async () => {
  const known = existsSync(fixture) ? JSON.parse(readFileSync(fixture, 'utf8')) : {};
  const now = {};
  for (const dir of readdirSync(kernels).sort()) {
    if (!existsSync(`${kernels}${dir}/kernel.mjs`)) continue;
    const mod = await import(pathToFileURL(`${kernels}${dir}/kernel.mjs`).href);
    const kernel = mod.default ?? mod;
    if (typeof kernel?.run !== 'function' || !kernel.meta) continue;
    now[kernel.meta.id] = { version: kernelVersion(kernel), fingerprint: await fingerprint(kernel) };
  }
  const stale = [];
  for (const [id, cur] of Object.entries(now)) {
    const was = known[id];
    if (was && was.version === cur.version && was.fingerprint !== cur.fingerprint) stale.push(`${id}: its readouts changed but its version is still ${cur.version}: raise meta.version`);
  }
  if (process.env.UPDATE_KERNEL_FINGERPRINTS) {
    assert.deepEqual(stale, [], 'refusing to refresh fingerprints of kernels whose version was not raised');
    writeFileSync(fixture, `${JSON.stringify(now, null, 2)}\n`);
    return;
  }
  assert.deepEqual(stale, []);
  const missing = Object.keys(now).filter((id) => !known[id] || known[id].version !== now[id].version);
  assert.deepEqual(missing, [], 'new kernels or versions: refresh the fingerprints (see the comment at the top of this file)');
});
