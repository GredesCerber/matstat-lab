import { expect, test } from '@playwright/test';
import { orbits, stations } from '../../src/app/stations/catalog.ts';
import { installLeakProbe, leftOver } from './support/leak-probe.mjs';

// #199: closing a station or a lecture leaves nothing running. A probe injected before the app loads
// (support/leak-probe.mjs) counts live requestAnimationFrame chains, intervals, workers and WebGL contexts.
// With the scene at rest and the dock closed the counts are the baseline; every station of an orbit is opened and
// closed in turn, then one lecture of that orbit is opened, walked through every step and closed, and after each
// close the counts must come back down to the baseline. A leak fails the test with the station or lecture named.
// The second test repeats the sequence 10 times and reads the heap after a forced GC: it must grow by less than
// 10% between round 2 and round 10.
// Owner preference (#94): the Earth always turns and experiments autoplay, so motion is not reduced here; the
// turning globe is part of the baseline.

/** One lecture per orbit: a step lecture (L3) and story lectures with live figures (L5, L8, L11). */
const lectureOf = { probability: 3, variables: 5, limits: 8, statistics: 11 };
const visibleStations = (orbit) => stations.filter((s) => s.orbit === orbit && !s.hidden);

async function cdp(page) {
  const session = await page.context().newCDPSession(page);
  return {
    async gc() {
      await session.send('HeapProfiler.collectGarbage');
      await session.send('HeapProfiler.collectGarbage');
    },
    async heap() {
      return (await session.send('Runtime.getHeapUsage')).usedSize;
    },
  };
}

async function counts(page, devtools) {
  await devtools.gc(); // a WebGL context whose canvas is gone counts only until it is collected
  return page.evaluate(() => window.__leakProbe.measure());
}

/** Moves the address without a reload, so the probe keeps its counts. */
const go = (page, hash) => page.evaluate((h) => { window.location.hash = h; }, hash);

/** The scene at rest on `orbit`, dock closed: the counts to come back to. */
async function atRest(page, devtools, orbit) {
  await go(page, `#orbit/${orbit}`);
  await expect(page.getByRole('img', { name: /Earth point cloud|облако точек/i })).toBeVisible();
  await expect(page.getByTestId('station-dock')).toHaveCount(0);
  await page.waitForTimeout(1500); // the first frames of the scene settle
  return counts(page, devtools);
}

/** Opens a station from its address, waits for its first readout, then closes it with the dock's close button. */
async function openAndClose(page, station) {
  await go(page, `#station/${station.id}`);
  const dock = page.getByTestId('station-dock');
  await expect(dock, `station ${station.id} did not open`).toBeVisible();
  // #258: the convergence laboratory ('lab') has no main value; like a kernel station it shows a readouts table.
  if (station.kind === 'kernel' || station.kind === 'lab') {
    const readouts = dock.getByRole('table', { name: /Readouts|Показания/ });
    await expect(readouts.locator('tbody tr').first(), `station ${station.id} shows no readout`).toBeVisible({ timeout: 30_000 });
  } else {
    await expect(dock.locator('.method-value strong'), `station ${station.id} shows no main value`).toBeVisible({ timeout: 30_000 });
  }
  await page.waitForTimeout(800); // let its animations and autoplay start, so there is something to stop
  await dock.locator('.scene-dock-close').click();
  await expect(dock, `station ${station.id} did not close`).toHaveCount(0);
}

/** Opens lecture `n` at step 1, moves through every step, then closes it with the dock's close button. */
async function walkLecture(page, n) {
  await go(page, `#lecture/${n}/1`);
  const dock = page.getByTestId('lecture-dock');
  await expect(dock, `lecture ${n} did not open`).toBeVisible();
  const counter = page.getByTestId('step-counter');
  await expect(counter).toHaveText(/1\s*\/\s*\d+/);
  const total = Number((await counter.textContent()).match(/\/\s*(\d+)/)[1]);
  // Story lectures scroll their text (ArrowDown moves to the next beat); step lectures turn the page (ArrowRight).
  const key = (await dock.getAttribute('class')).includes('scene-dock--story') ? 'ArrowDown' : 'ArrowRight';
  for (let step = 2; step <= total; step += 1) {
    await page.keyboard.press(key);
    await expect(page, `lecture ${n} did not move to step ${step}`).toHaveURL(new RegExp(`#lecture/${n}/${step}(\\?|$)`));
    await expect(counter).toHaveText(new RegExp(`\\b${step}\\s*/\\s*${total}\\b`));
    await page.waitForTimeout(300); // each step's figure starts before the next one
  }
  await dock.locator('.scene-dock-close').click();
  await expect(dock, `lecture ${n} did not close`).toHaveCount(0);
}

/** Waits until nothing is left above the baseline; fails naming `what` and what it left running. */
async function backToBaseline(page, devtools, base, what) {
  let last = [];
  await expect.poll(async () => {
    last = leftOver(await counts(page, devtools), base);
    return last;
  }, { timeout: 15_000, intervals: [250, 500, 1000, 2000] }).toEqual([]).catch(() => {
    throw new Error(`${what} left something running after it closed: ${last.join('; ')}`);
  });
}

test.beforeEach(async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'forced GC and heap readings need the Chrome DevTools Protocol');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(installLeakProbe);
});

test.describe('#199 leak check: counts', () => {
  test.describe.configure({ timeout: 300_000 });
  for (const orbit of orbits) {
    const n = lectureOf[orbit.id];
    test(`#199 the ${orbit.id} stations and lecture ${n} leave no loops, intervals, workers or GL contexts after they close`, async ({ page }) => {
      const devtools = await cdp(page);
      await page.goto(`/#orbit/${orbit.id}`);
      const base = await atRest(page, devtools, orbit.id);
      for (const station of visibleStations(orbit.id)) {
        await openAndClose(page, station);
        await backToBaseline(page, devtools, base, `station ${station.id}`);
      }
      await walkLecture(page, n);
      await backToBaseline(page, devtools, base, `lecture ${n}`);
    });
  }
});

test.describe('#199 leak check: heap', () => {
  test.describe.configure({ timeout: 1_200_000 });
  test('#199 ten rounds of the limits stations and lecture 8 grow the heap by less than 10% from round 2 to round 10', async ({ page }) => {
    const devtools = await cdp(page);
    await page.goto('/#orbit/limits');
    await atRest(page, devtools, 'limits');
    const heaps = [];
    for (let round = 1; round <= 10; round += 1) {
      for (const station of visibleStations('limits')) await openAndClose(page, station);
      await walkLecture(page, lectureOf.limits);
      await atRest(page, devtools, 'limits');
      await devtools.gc();
      heaps.push(await devtools.heap());
    }
    const mb = heaps.map((bytes) => (bytes / 2 ** 20).toFixed(1));
    console.log(`#199 heap after each round (MB): ${mb.join(', ')}`);
    const growth = heaps[9] / heaps[1] - 1;
    expect(growth, `the heap grew ${(growth * 100).toFixed(1)}% from round 2 to round 10 (MB per round: ${mb.join(', ')})`).toBeLessThan(0.1);
  });
});
