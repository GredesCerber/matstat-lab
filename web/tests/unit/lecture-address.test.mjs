// The app adds the carried sample to the address, a lecture writes its step there. Both run here for real (React, the app
// and the lecture players) on a page without a browser: the address must settle after at most one correction.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';
import { installFakePage } from './fake-page.mjs';

const webDir = fileURLToPath(new URL('../../', import.meta.url));
const SAMPLE = '{"seed":42,"n":10,"law":1,"digits":2,"view":0}';
const CARRIED = 'carried=' + encodeURIComponent(SAMPLE);
const START = '#station/sample?seed=42';
const steps = (n) => JSON.parse(readFileSync(join(webDir, `src/app/content/lectures/L${String(n).padStart(2, '0')}.json`), 'utf8')).steps.length;
const lectures = Array.from({ length: 12 }, (_, i) => ({ n: i + 1, total: steps(i + 1) }));

// What needs a real screen is left out: the scene, the panel frame, KaTeX, the live figures and the stations' own bodies.
// The two station bodies do what the real ones do with the address: they report their state on every run.
const reporting = (name, args) => `import { createElement as h, useEffect } from 'react';
export function ${name}(p) { useEffect(() => { p.onState(${args}); }, [p.seed]); return h('button', { 'data-testid': 'carry', onClick: () => p.onCarry(${SAMPLE}) }); }`;
const stubs = {
  './observatory': "export const Observatory = (p) => p.overlay; export const SampleRecord = () => null;",
  './stations/station-dock': "import { createElement as h } from 'react'; export const SceneDock = (p) => h('section', { 'data-testid': p.testId }, p.children);",
  './stations/kernel-station': reporting('KernelStation', 'p.seed, p.params, {}, [], {}'),
  './stations/convergence-lab': reporting('ConvergenceLab', '7, { n: 64 }, null'),
  '../math': 'export const MathText = (p) => p.text; export const Tex = () => null; export const mathToPlain = (t) => t;',
  './math': 'export const MathText = (p) => p.text;',
  './figures': 'export const findFigure = () => null; export const figureParams = () => ({});',
};
const stubPlugin = {
  name: 'stubs', enforce: 'pre',
  resolveId: (id, from) => (stubs[id] && /src\/app\/(app|lectures\/(player|story|catalog|portal))\.tsx?$/.test(from ?? '') ? `\0stub:${id}` : undefined),
  load: (id) => (id.startsWith('\0stub:') ? stubs[id.slice(6)] : undefined),
};

let out, page, mountApp;
before(async () => {
  out = mkdtempSync(join(tmpdir(), 'statum-lecture-address-'));
  await build({
    root: webDir, configFile: false, logLevel: 'error', plugins: [stubPlugin],
    ssr: { noExternal: true },
    build: { ssr: 'src/app/app.tsx', outDir: out, emptyOutDir: true, copyPublicDir: false, minify: false, target: 'node22' },
  });
  writeFileSync(join(out, 'package.json'), '{"type":"module"}');
  page = installFakePage(START);
  ({ mountApp } = await import(pathToFileURL(join(out, 'app.js')).href));
  mountApp(page.root);
  page.click(await shown('carry'));
  await settled();
  assert.equal(new URLSearchParams(page.hash.split('?')[1]).get('carried'), SAMPLE, 'the station put the sample into the address');
}, { timeout: 600_000 });
after(() => { page?.stop(); if (out) rmSync(out, { recursive: true, force: true }); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(value, what) {
  for (const end = Date.now() + 20_000; Date.now() < end; await sleep(5)) { const v = value(); if (v) return v; }
  assert.fail(`${what} did not appear, the address is ${page.hash}`);
}
const shown = (id) => until(() => page.find((n) => n.getAttribute('data-testid') === id), id);
/**
 * Waits until 15 turns of the event loop brought no hashchange; an address that keeps changing stops at 50 of them. Turns,
 * not milliseconds: React works in setImmediate, and on a busy machine a timer alone can be due before React's turn.
 */
async function settled() {
  for (let quiet = 0, last = page.events; quiet < 15 && page.events < 50; quiet++) {
    await sleep(3);
    await new Promise((r) => setImmediate(r));
    if (page.events !== last) { last = page.events; quiet = 0; }
  }
}
/** Does `act`, waits, and returns the hashchange events and the history entries it cost. */
async function count(act) {
  page.events = 0;
  const entries = page.entries;
  act();
  await settled();
  return { events: page.events, added: page.entries - entries };
}
async function openLecture(hash, step, total) {
  const cost = await count(() => page.open(hash));
  const player = await shown('lecture-player');
  await settled();
  cost.events = page.events;
  assert.ok(player.textContent.includes(`Step ${step} / ${total}`), `${hash} shows step ${step}`);
  return cost;
}

for (const { n, total } of lectures) {
  test(`lecture ${n} with a carried sample: the address settles and keeps the sample`, async () => {
    await count(() => page.open(START));
    // A plain link: one navigation, nothing to correct.
    assert.deepEqual(await openLecture(`#lecture/${n}/2`, 2, total), { events: 1, added: 1 });
    assert.equal(page.hash, `#lecture/${n}/2?${CARRIED}`);
    // A step past the last one and a step that is no number: the nearest real step, at most one correction.
    for (const [link, step] of [['999', total], ['x', 1]]) {
      const cost = await openLecture(`#lecture/${n}/${link}`, step, total);
      assert.ok(cost.events <= 2, `${cost.events} hashchange events for the step "${link}"`);
      assert.equal(cost.added, 1);
      assert.equal(page.hash, `#lecture/${n}/${step}?${CARRIED}`);
    }
    // Back at a station the sample is still there.
    assert.deepEqual(await count(() => page.open('#station/estimation?seed=7')), { events: 1, added: 1 });
    assert.equal(page.hash, `#station/estimation?seed=7&${CARRIED}`);
    assert.ok(page.find((e) => e.getAttribute('data-testid') === 'carried-chip'));
  });

  test(`lecture ${n} with a carried sample: presenter mode, back and forward`, async () => {
    await openLecture(`#lecture/${n}/2`, 2, total);
    assert.deepEqual(await count(() => page.key('p')), { events: 1, added: 1 });
    assert.equal(page.hash, `#lecture/${n}/2?present=1&${CARRIED}`);
    assert.deepEqual(await count(() => page.back()), { events: 1, added: 0 });
    assert.equal(page.hash, `#lecture/${n}/2?${CARRIED}`);
    assert.deepEqual(await count(() => page.forward()), { events: 1, added: 0 });
    assert.equal(page.hash, `#lecture/${n}/2?present=1&${CARRIED}`);
  });

  test(`lecture ${n}: a shared link brings its own sample, in either order of the query`, async () => {
    const other = 'carried=' + encodeURIComponent('{"seed":5,"n":20,"law":3,"digits":1,"view":0,"custom":"0 1 | 0.2 0.8"}');
    for (const query of [`present=1&${other}`, `${other}&present=1`]) {
      await count(() => page.open(START));
      const cost = await openLecture(`#lecture/${n}/2?${query}`, 2, total);
      assert.ok(cost.events <= 2, `${cost.events} hashchange events`);
      assert.equal(cost.added, 1);
      const [path, written] = page.hash.split('?');
      const q = new URLSearchParams(written);
      assert.equal(path, `#lecture/${n}/2`);
      assert.equal(q.get('present'), '1');
      assert.equal(JSON.parse(q.get('carried')).custom, '0 1 | 0.2 0.8');
      assert.match((await shown('carried-chip')).textContent, /n = 20.*seed 5/);
    }
    await count(() => page.open(`${START}&${CARRIED}`));
  });
}

test('a key or a link that leads to the step already open adds no history entry', async () => {
  const { n, total } = lectures[0];
  await openLecture(`#lecture/${n}/1`, 1, total);
  assert.deepEqual(await count(() => page.key('Home')), { events: 0, added: 0 });
  assert.deepEqual(await count(() => page.click(page.find((e) => e.getAttribute('aria-current') === 'step'))), { events: 0, added: 0 });
  assert.deepEqual(await count(() => page.key('End')), { events: 1, added: 1 });
  assert.deepEqual(await count(() => page.key('ArrowRight')), { events: 0, added: 0 });
  assert.equal(page.hash, `#lecture/${n}/${total}?${CARRIED}`);
});

test('an empty `carried=` in a lecture link settles and keeps the sample', async () => {
  for (const n of [1, 5]) {
    for (const query of ['carried=', 'present=1&carried=']) {
      await count(() => page.open(`${START}&${CARRIED}`));
      const cost = await openLecture(`#lecture/${n}/2?${query}`, 2, steps(n));
      assert.ok(cost.events <= 2, `${cost.events} hashchange events for lecture ${n} and "${query}"`);
      assert.ok(page.hash.endsWith(CARRIED), page.hash);
    }
  }
});

test('the other views settle with a carried sample too', async () => {
  for (const hash of ['#station/sample?seed=9', '#station/convergence?seed=7', '#orbit/variables', '#lectures', '#notes', '#record']) {
    assert.deepEqual(await count(() => page.open(hash)), { events: 1, added: 1 }, hash);
    assert.equal(new URLSearchParams(page.hash.split('?')[1]).get('carried'), SAMPLE, hash);
  }
});

test('a dismissed sample leaves the address of a lecture and does not come back', async () => {
  for (const n of [1, 5]) {
    await count(() => page.open(`${START}&${CARRIED}`));
    await openLecture(`#lecture/${n}/2`, 2, steps(n));
    page.click(page.find((e) => e.getAttribute('aria-label') === 'Dismiss carried sample'));
    await settled();
    assert.equal(page.hash, `#lecture/${n}/2`);
    assert.deepEqual(await count(() => page.open(`#lecture/${n}/3`)), { events: 1, added: 1 });
    assert.equal(page.hash, `#lecture/${n}/3`);
  }
});

// Last: each lecture gets a fresh page, as after a reload or in a new tab.
test('a lecture address with a carried sample opens as it is after a reload', async () => {
  for (const { n, total } of lectures) {
    page.stop();
    page = installFakePage(`#lecture/${n}/2?${CARRIED}`);
    mountApp(page.root);
    assert.ok((await shown('lecture-player')).textContent.includes(`Step 2 / ${total}`));
    await settled();
    assert.deepEqual([page.events, page.entries, page.hash], [0, 1, `#lecture/${n}/2?${CARRIED}`]);
    assert.match((await shown('carried-chip')).textContent, /n = 10.*seed 42/);
  }
});
