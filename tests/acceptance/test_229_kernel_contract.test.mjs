import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { classifyLastResultsKey } from '../../contracts/last-results-version.mjs';

const root = new URL('../../', import.meta.url);

test('#229 documents the actual URL route and worker message protocol', async () => {
  const [route, worker, contract] = await Promise.all([
    readFile(new URL('web/src/app/stations/route.ts', root), 'utf8'),
    readFile(new URL('web/src/app/stations/kernel-worker.ts', root), 'utf8'),
    readFile(new URL('contracts/kernel.md', root), 'utf8'),
  ]);
  assert.match(contract, /web\/src\/app\/stations\/route\.ts/);
  for (const field of ['orbit', 'station', 'seed', 'params', 'texts', 'snaps', 'drawer', 'lecture', 'back', 'present']) {
    assert.match(route, new RegExp(`\\b${field}\\b`));
    assert.ok(contract.includes(`\`${field}\``), `route field ${field} is documented`);
  }
  for (const field of ['id', 'kernel', 'station', 'params', 'seed', 'ok', 'result', 'error', 'ms']) {
    assert.match(worker, new RegExp(`\\b${field}\\b`));
    assert.ok(contract.includes(`\`${field}\``), `worker field ${field} is documented`);
  }
  assert.match(contract, /no progress messages|does not send progress/i);
  assert.match(contract, /no cancel message|does not accept cancellation/i);
});

test('#229 names supported and rejected local-storage namespace versions', () => {
  assert.deepEqual(classifyLastResultsKey('statum-lab:v1:distribution'), { supported: true, version: 1, module: 'distribution' });
  assert.deepEqual(classifyLastResultsKey('statum-lab:v0:distribution'), { supported: false, version: 0, reason: 'unsupported_version' });
  assert.deepEqual(classifyLastResultsKey('statum-lab:v01:distribution'), { supported: false, version: 1, reason: 'noncanonical_version' });
  assert.deepEqual(classifyLastResultsKey('statum-lab:v001:distribution'), { supported: false, version: 1, reason: 'noncanonical_version' });
  assert.deepEqual(classifyLastResultsKey(null), { supported: false, reason: 'invalid_key' });
  // Namespace classification alone does not validate the record or known module ids.
  assert.deepEqual(classifyLastResultsKey('statum-lab:v1:not-a-module'), { supported: true, version: 1, module: 'not-a-module' });
  assert.deepEqual(classifyLastResultsKey('other:v1:distribution'), { supported: false, reason: 'invalid_key' });
});

test('#229 documents every exported kernel type and its declared field names', async () => {
  const [source, contract] = await Promise.all([
    readFile(new URL('web/src/app/stations/kernel-contract.ts', root), 'utf8'),
    readFile(new URL('contracts/kernel.md', root), 'utf8'),
  ]);
  const names = [...source.matchAll(/export type (\w+)\s*=/g)].map((m) => m[1]);
  for (const name of names) assert.ok(contract.includes(`\`${name}\``), `exported type ${name} is documented`);
  const declarations = source.split('/** Whether a parameter')[0].replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const fields = new Set([...declarations.matchAll(/\b([A-Za-z_$][\w$]*)\s*\??\s*:/g)].map((m) => m[1]));
  for (const field of fields) assert.ok(contract.includes(`\`${field}\``), `kernel field ${field} is documented`);
});

test('#229 documents every current literal value for series kind and tone', async () => {
  const [source, contract] = await Promise.all([
    readFile(new URL('web/src/app/stations/kernel-contract.ts', root), 'utf8'),
    readFile(new URL('contracts/kernel.md', root), 'utf8'),
  ]);
  const seriesKindDeclaration = source.match(/export type SeriesKind = ([^;]+);/)?.[1] ?? '';
  const toneDeclaration = source.match(/tone\?: ([^;]+);/)?.[1] ?? '';
  const seriesKinds = [...seriesKindDeclaration.matchAll(/'([^']+)'/g)].map((match) => match[1]);
  const ghostUnion = toneDeclaration.match(/ghost-\$\{([^}]+)\}/);
  const namedTones = [...toneDeclaration.replace(ghostUnion?.[0] ?? '', '').matchAll(/'([^']+)'/g)].map((match) => match[1]);
  const ghostSuffixes = ghostUnion?.[1] ?? '';
  const tones = [...namedTones, ...[...ghostSuffixes.matchAll(/'([^']+)'/g)].map((match) => `ghost-${match[1]}`)];

  assert.ok(seriesKinds.length > 0, 'the current SeriesKind union should be read');
  assert.ok(tones.length > 0, 'the current tone union should be read');
  for (const value of seriesKinds) assert.ok(contract.includes(`\`${value}\``), `SeriesKind value ${value} is documented`);
  for (const value of tones) assert.ok(contract.includes(`\`${value}\``), `Series tone ${value} is documented`);
});

test('#229 documents the live urn payload and sequential Bayes observation semantics', async () => {
  const contract = await readFile(new URL('contracts/kernel.md', root), 'utf8');

  assert.match(contract, /\| `KernelResult` \|[^\n]*optional[^\n]*`urn`/);
  assert.match(contract, /\| `Urn` \|[^\n]*`counts` has six nonnegative integer ball counts/);
  assert.match(contract, /`r` is the effective balls per sample/);
  assert.match(contract, /`focus` is the zero-based colour index 0…5/);
  assert.match(contract, /`samples` contains the first eight samples from the seeded repetitions/);
  assert.match(contract, /`balls` lists zero-based ball IDs/);
  assert.match(contract, /`colours` gives the matching zero-based colour index for each ball/);
  assert.match(contract, /`law` contains exact probability strings indexed by `s`/);
  assert.match(contract, /`UrnDraw` station component animates the first sample's `balls`/);
  assert.match(contract, /Optional `observe` records the sequential observation exercise/);
  assert.match(contract, /`truth` is the zero-based index 0…2 of the true hypothesis/);
  assert.match(contract, /`seq` contains up to 20 observations/);
  assert.match(contract, /`beliefs` has one entry before the sequence and one after each observation/);
  assert.match(contract, /after an impossible observation, that and later belief entries are null/);
});
