// #197: one device quality profile (web/src/app/quality.ts): the decision table, the `?quality=` override kept in
// localStorage, and the once-per-session step-down on a median frame time over 3 s above 33 ms.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  createQuality,
  decideQuality,
  frameMonitor,
  lowerQuality,
  MONITOR,
  QUALITY_KEY,
  QUALITY_PROFILES,
  QUALITY_STEP_KEY,
  qualityParam,
  scaledCount,
} from '../../src/app/quality.ts';
import { parseRoute } from '../../src/app/stations/route.ts';

const desktop = { cores: 16, memory: 8, coarse: false, width: 1440, height: 900, dpr: 2, saveData: false };

test('the three profiles: high keeps the old renderer values, low is DPR 1, 30 fps, a third of the particles, no blur', () => {
  assert.deepEqual(QUALITY_PROFILES.high, { level: 'high', dprCap: 2, frameMs: 16, particleScale: 1, blur: true });
  assert.deepEqual(QUALITY_PROFILES.medium, { level: 'medium', dprCap: 1.5, frameMs: 22, particleScale: 0.6, blur: true });
  assert.deepEqual(QUALITY_PROFILES.low, { level: 'low', dprCap: 1, frameMs: 33, particleScale: 0.35, blur: false });
  const { high, medium, low } = QUALITY_PROFILES;
  assert.ok(high.dprCap > medium.dprCap && medium.dprCap > low.dprCap && low.dprCap <= 1);
  assert.ok(high.frameMs < medium.frameMs && medium.frameMs < low.frameMs && low.frameMs >= 33);
  assert.ok(high.particleScale > medium.particleScale && medium.particleScale > low.particleScale && low.particleScale > 0);
});

test('the decision table', () => {
  const rows = [
    ['a desktop with 16 cores and 8 GB', {}, 'high'],
    ['unknown cores and memory (Safari, Firefox)', { cores: null, memory: null }, 'high'],
    ['Save-Data or prefers-reduced-data', { saveData: true }, 'low'],
    ['2 GB of memory', { memory: 2 }, 'low'],
    ['1 GB of memory', { memory: 1 }, 'low'],
    ['2 cores', { cores: 2 }, 'low'],
    ['a large tablet: touch with 5.6 MP of device pixels', { coarse: true, width: 1024, height: 1366, dpr: 2 }, 'low'],
    ['a phone at DPR 3 (3.6 MP)', { coarse: true, width: 430, height: 932, dpr: 3 }, 'medium'],
    ['a small tablet at DPR 2 (3.9 MP)', { coarse: true, width: 820, height: 1180, dpr: 2 }, 'medium'],
    ['4 cores', { cores: 4 }, 'medium'],
    ['3 cores', { cores: 3 }, 'medium'],
    ['4 GB', { memory: 4 }, 'medium'],
    ['8 cores and 8 GB', { cores: 8, memory: 8 }, 'high'],
    ['a big desktop screen is not a reason to drop (fine pointer)', { width: 3840, height: 2160, dpr: 2 }, 'high'],
    ['a zero core count means unknown, not weak', { cores: 0 }, 'high'],
  ];
  for (const [name, change, level] of rows) assert.equal(decideQuality({ ...desktop, ...change }), level, name);
});

test('particle counts scale by particleScale: all at high, a share below, never more than n or fewer than min', () => {
  assert.equal(scaledCount(2500, QUALITY_PROFILES.high.particleScale), 2500);
  assert.equal(scaledCount(2500, QUALITY_PROFILES.medium.particleScale), 1500);
  assert.equal(scaledCount(2500, QUALITY_PROFILES.low.particleScale), 875);
  assert.equal(scaledCount(240, QUALITY_PROFILES.low.particleScale), 84);
  assert.equal(scaledCount(2, 0.35), 1, 'at least one');
  assert.equal(scaledCount(2, 0.35, 5), 2, 'never more than there are');
  assert.equal(scaledCount(0, 0.35), 0);
  assert.equal(scaledCount(10, 3), 10);
});

test('a level only steps down: high → medium → low → low', () => {
  assert.equal(lowerQuality('high'), 'medium');
  assert.equal(lowerQuality('medium'), 'low');
  assert.equal(lowerQuality('low'), 'low');
});

test('?quality= is read from the hash query (the app routes by hash) or the search part; the hash wins', () => {
  assert.equal(qualityParam('?quality=low', ''), 'low');
  assert.equal(qualityParam('', '#station/sample?seed=7&quality=medium'), 'medium');
  assert.equal(qualityParam('', '#orbit/limits?quality=HIGH'), 'high');
  assert.equal(qualityParam('?quality=low', '#orbit/limits?quality=high'), 'high');
  assert.equal(qualityParam('?quality=auto', ''), 'auto');
  assert.equal(qualityParam('?quality=ultra', '#station/x?quality=1'), null);
  assert.equal(qualityParam('', '#station/x?seed=1'), null);
});

test('the route ignores quality: it is not a station parameter or a typed text', () => {
  const route = parseRoute('#station/sample?seed=7&quality=low');
  assert.equal(route.station, 'sample');
  assert.deepEqual(route.texts, {});
  assert.deepEqual(route.params, {});
});

function store(init = {}) {
  const map = new Map(Object.entries(init));
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
}
function env({ signals = desktop, search = '', hash = '', local = store(), session = store() } = {}) {
  const applied = [], logs = [];
  const e = { signals: () => signals, search: () => search, hash: () => hash, local, session, apply: (l) => applied.push(l), log: (m) => logs.push(m) };
  return { e, applied, logs, local, session };
}

test('?quality= forces the level and keeps it in localStorage; a later visit without it keeps the forced level', () => {
  const first = env({ search: '?quality=low' });
  const q = createQuality(first.e);
  assert.equal(q.level, 'low');
  assert.equal(q.forced, true);
  assert.equal(q.detected, 'high');
  assert.equal(first.local.getItem(QUALITY_KEY), 'low');
  assert.deepEqual(first.applied, ['low']);
  assert.equal(q.profile.dprCap, 1);

  const later = createQuality(env({ local: first.local }).e);
  assert.equal(later.level, 'low');
  assert.equal(later.forced, true);

  const weak = createQuality(env({ signals: { ...desktop, cores: 2 }, hash: '#orbit/limits?quality=high' }).e);
  assert.equal(weak.level, 'high', 'a forced level wins over the detected one');
});

test('?quality=auto forgets the forced level; a stored value that is not a level is ignored', () => {
  const local = store({ [QUALITY_KEY]: 'low' });
  const q = createQuality(env({ local, search: '?quality=auto' }).e);
  assert.equal(q.level, 'high');
  assert.equal(q.forced, false);
  assert.equal(local.getItem(QUALITY_KEY), null);
  assert.equal(createQuality(env({ local: store({ [QUALITY_KEY]: 'ultra' }) }).e).level, 'high');
});

test('a hash change that carries ?quality= switches the level and tells the listeners', () => {
  let hash = '#orbit/limits';
  const { e, applied } = env();
  e.hash = () => hash;
  const q = createQuality(e);
  let told = 0;
  q.subscribe(() => told++);
  hash = '#orbit/limits?quality=medium';
  q.refresh();
  assert.equal(q.level, 'medium');
  assert.equal(told, 1);
  assert.deepEqual(applied, ['high', 'medium']);
  q.refresh();
  assert.equal(told, 1, 'no change, no notice');
});

/** Feeds `ms` of frames `gap` ms apart, starting after `t`; returns the new time and how many times it fired. */
function run(sample, t, ms, gap) {
  let fired = 0;
  for (const end = t + ms; t < end; ) {
    t += gap;
    if (sample(t)) fired++;
  }
  return { t, fired };
}

test('the monitor fires once when the median frame time over 3 s exceeds 33 ms, then stops', () => {
  const m = frameMonitor();
  let r = run((t) => m.sample(t), 0, MONITOR.settleMs + MONITOR.windowMs + 100, 40);
  assert.equal(r.fired, 1);
  assert.equal(m.done, true);
  r = run((t) => m.sample(t), r.t, 10_000, 60);
  assert.equal(r.fired, 0, 'it never fires twice');
});

test('the monitor does not fire on 60 or 30 fps, on a few long frames, on pauses or on a slow start', () => {
  const fast = frameMonitor();
  assert.equal(run((t) => fast.sample(t), 0, 20_000, 16.7).fired, 0);
  const thirty = frameMonitor();
  assert.equal(run((t) => thirty.sample(t), 0, 20_000, 33).fired, 0, '33 ms is the limit, not above it');

  // One frame in four takes 120 ms: the median stays at 16.7.
  const spiky = frameMonitor();
  let t = 0, fired = 0;
  for (let i = 0; i < 2000; i++) { t += i % 4 ? 16.7 : 120; if (spiky.sample(t)) fired++; }
  assert.equal(fired, 0);

  // A hidden tab or a stopped loop: one gap of seconds between fast frames is a pause, not a slow frame.
  const paused = frameMonitor();
  t = 0; fired = 0;
  for (let i = 0; i < 40; i++) { t += i % 2 ? 16.7 : 2000; if (paused.sample(t)) fired++; }
  assert.equal(fired, 0);

  // The first second (fonts, lazy chunks) is not judged: a slow second then fast frames.
  const start = frameMonitor();
  let r = run((x) => start.sample(x), 0, 1000, 60);
  r = run((x) => start.sample(x), r.t, 6000, 16.7);
  assert.equal(r.fired, 0);
});

test('two loops in one animation frame share its timestamp and are counted once', () => {
  const m = frameMonitor();
  let t = 0, fired = 0;
  // Each display frame is 20 ms; two loops report it. Counted twice with a 0 ms gap the median would look fast.
  for (let i = 0; i < 400; i++) { t += 20; if (m.sample(t)) fired++; if (m.sample(t)) fired++; }
  assert.equal(fired, 0);
  const slow = frameMonitor();
  t = 0; fired = 0;
  for (let i = 0; i < 400; i++) { t += 45; if (slow.sample(t)) fired++; if (slow.sample(t)) fired++; }
  assert.equal(fired, 1);
});

test('slow frames step the level down once per session, never up, and log it; the step holds over a reload', () => {
  const session = store();
  const { e, applied, logs } = env({ session });
  const q = createQuality(e);
  let told = 0;
  q.subscribe(() => told++);
  let t = 0;
  for (let i = 0; i < 400; i++) q.frame((t += 50));
  assert.equal(q.level, 'medium');
  assert.equal(q.stepped, true);
  assert.equal(told, 1);
  assert.deepEqual(applied, ['high', 'medium']);
  assert.equal(logs.length, 1);
  assert.match(logs[0], /high → medium/);
  assert.equal(session.getItem(QUALITY_STEP_KEY), 'medium');

  for (let i = 0; i < 400; i++) q.frame((t += 50));
  assert.equal(q.level, 'medium', 'only once per session');
  for (let i = 0; i < 2000; i++) q.frame((t += 16.7));
  assert.equal(q.level, 'medium', 'never back up within the session');

  const reloaded = createQuality(env({ session }).e);
  assert.equal(reloaded.level, 'medium', 'a reload in the same tab keeps the lower level');
  t = 0;
  for (let i = 0; i < 400; i++) reloaded.frame((t += 50));
  assert.equal(reloaded.level, 'medium', 'and it does not step again');
});

test('without sessionStorage a step taken in the page still holds when the address changes', () => {
  const { e } = env();
  e.session = null;
  const q = createQuality(e);
  let t = 0;
  for (let i = 0; i < 400; i++) q.frame((t += 50));
  assert.equal(q.level, 'medium');
  q.refresh();
  assert.equal(q.level, 'medium');
});

test('a forced level never steps down by itself, and without a logger nothing is logged', () => {
  const q = createQuality(env({ search: '?quality=high' }).e);
  let t = 0;
  for (let i = 0; i < 400; i++) q.frame((t += 50));
  assert.equal(q.level, 'high');

  const quiet = env();
  quiet.e.log = null;
  const p = createQuality(quiet.e);
  t = 0;
  for (let i = 0; i < 400; i++) p.frame((t += 50));
  assert.equal(p.level, 'medium');
  assert.equal(quiet.logs.length, 0);
});

test('the step-down log is for dev builds only', () => {
  const source = readFileSync(new URL('../../src/app/quality.ts', import.meta.url), 'utf8');
  assert.match(source, /import\.meta\.env\?\.DEV/);
  assert.match(source, /log: dev \? /);
});
