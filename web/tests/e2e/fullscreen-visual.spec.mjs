// #95: the owner's fullscreen rule, checked at 1366x768, 1920x1080 and 3840x2160.
//
// 1. Layout, at all three sizes, on the scene of each orbit and on every station the scene lists (catalog.ts; the
//    hidden, URL-only stations are left out): no scrollbar and nothing to scroll, the scene fills the viewport, no
//    border or outline frames the scene, and no text is cut by its box (glyph boxes against every clipping box; see
//    tests/e2e/support/fullscreen-layout.mjs, unit-tested in tests/unit/fullscreen-layout.test.mjs). The home-card
//    summaries are clamped to two lines on purpose (captain, #462/#497): they are checked for the clamp, for the full
//    localized summary in the card's accessible name, and for the whole summary in the opened station instead.
// 2. The Earth turns by itself: under the default motion setting its camera angle changes over 3 s without input.
// 3. Screenshot baselines at 1366x768: the scene on each orbit and three stations, on a stopped page clock
//    (frame-clock.mjs) under reduced motion, so the globe, the stations and their timers hold still.
//
// BASELINES: no PNG is committed with this spec. The baselines are Linux captures (the platform CI runs), named
// `<scene>-desktop-linux.png` in fullscreen-visual.spec.mjs-snapshots/. The first run on Linux creates them:
//     cd web && npm run e2e:baseline
// then review the PNGs and commit them. Until a baseline exists for the platform running the suite, its screenshot
// test is skipped (a plain run would write it and fail). Once it exists, an unintended change fails the comparison and
// Playwright attaches the expected, actual and diff images to the report (its default; nothing here turns that off).
import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { orbits, stations } from '../../src/app/stations/catalog.ts';
import { advance, advanceUntil, installClock, shown } from './frame-clock.mjs';
import {
  FULLSCREEN_VIEWPORTS,
  LAYOUT_OPTIONS,
  fullscreenProblems,
  installEarthCameraProbe,
  measureFullscreen,
  summaryNamePattern,
} from './support/fullscreen-layout.mjs';

// 28 routes at 4K on a software rasterizer, with the other workers busy: a roomy limit.
test.describe.configure({ timeout: 360_000 });

const sizeOf = ({ width, height }) => `${width}x${height}`;
const squash = (text) => text.replace(/\s+/g, '');
const visibleStations = (orbit) => stations.filter((s) => s.orbit === orbit && !s.hidden);

/** The station's first result is on screen: the readouts table of a kernel station or of the Convergence Laboratory (#258), or a legacy station's main value. */
const readyLocator = (dock, station) => (station.kind === 'kernel' || station.kind === 'lab'
  ? dock.getByRole('table', { name: /Readouts|Показания/ }).locator('tbody tr').first()
  : dock.locator('.method-value strong'));

async function openScene(page, orbit) {
  await page.goto(`/#orbit/${orbit}`);
  await expect(page.locator('.orbital-field')).toBeVisible();
  await expect(page.locator('.orbital-lab')).toHaveAttribute('data-intro', 'false');
  await page.evaluate(() => document.fonts.ready);
}

async function openStation(page, station) {
  // The previous station's dock is marked first, so the checks below cannot pass on it before the new one mounts
  // (each station mounts a dock of its own).
  await page.locator('[data-testid="station-dock"]').evaluateAll((docks) => docks.forEach((d) => d.setAttribute('data-measured', '')));
  await page.goto(`/#station/${station.id}`);
  const dock = page.locator('[data-testid="station-dock"]:not([data-measured])');
  await expect(dock, `${station.id}: the dock opens`).toBeVisible();
  await expect(readyLocator(dock, station), `${station.id}: the first result shows`).toBeVisible({ timeout: 30_000 });
  await expect(dock.getByRole('alert'), `${station.id}: the station did not throw`).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  return dock;
}

/** Measures until the page keeps the rule or five tries have passed (a chart may still be settling its labels). */
async function measureLayout(page) {
  let measured = null;
  let problems = [];
  for (let attempt = 0; attempt < 5; attempt++) {
    if (attempt) await page.waitForTimeout(400);
    measured = await page.evaluate(measureFullscreen, LAYOUT_OPTIONS);
    problems = fullscreenProblems(measured);
    if (!problems.length) break;
  }
  return { measured, problems };
}

test.describe('fullscreen layout (#95)', () => {
  for (const viewport of FULLSCREEN_VIEWPORTS) {
    for (const orbit of orbits) {
      test(`${orbit.id} scene and its stations at ${sizeOf(viewport)}: no scroll, full-bleed scene, no frame, no cut text`, {
        tag: '@fullscreen',
      }, async ({ page }, info) => {
        await page.setViewportSize(viewport);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const report = [];

        await openScene(page, orbit.id);
        const scene = await measureLayout(page);
        report.push({ route: `#orbit/${orbit.id}`, ...scene });
        expect.soft(scene.problems, `#orbit/${orbit.id} at ${sizeOf(viewport)}`).toEqual([]);

        // The clamped summaries: one per station card, each in full in its card's accessible name.
        const cards = visibleStations(orbit.id).filter((s) => s.kind === 'kernel' || s.kind === 'lab').map((s) => s.id).sort();
        const summaries = new Map(scene.measured.summaries.filter((s) => s.id).map((s) => [s.id, s.text]));
        expect.soft([...summaries.keys()].sort(), `#orbit/${orbit.id}: one summary per station card`).toEqual(cards);
        for (const [id, text] of summaries) {
          await expect.soft(page.locator(`a.station-card[data-station-id="${id}"]`), `${id}: the card's name holds its whole summary`)
            .toHaveAccessibleName(summaryNamePattern(text));
        }

        for (const station of visibleStations(orbit.id)) {
          const dock = await openStation(page, station);
          const layout = await measureLayout(page);
          report.push({ route: `#station/${station.id}`, ...layout });
          expect.soft(layout.problems, `#station/${station.id} at ${sizeOf(viewport)}`).toEqual([]);
          if (!summaries.has(station.id)) continue;
          // The opened station repeats the whole summary in its lead (before the lecture tag and any back link).
          const lead = await dock.locator('.scene-dock-lead').evaluate((el) => {
            const copy = el.cloneNode(true);
            copy.querySelectorAll('[aria-hidden="true"], annotation, .dock-lecture, .dock-back').forEach((n) => n.remove());
            return copy.textContent;
          });
          expect.soft(squash(lead), `${station.id}: the station's lead is its whole summary`).toBe(squash(summaries.get(station.id)));
        }
        await info.attach(`fullscreen-layout-${orbit.id}-${sizeOf(viewport)}`, {
          body: JSON.stringify(report, null, 2),
          contentType: 'application/json',
        });
      });
    }
  }
});

test.describe('Earth auto-rotation (#95)', () => {
  for (const viewport of FULLSCREEN_VIEWPORTS) {
    test(`the Earth's camera turns by itself over 3 s without input at ${sizeOf(viewport)}`, async ({ page }, info) => {
      await page.setViewportSize(viewport);
      // The default motion setting: the scene holds still only under the system reduced-motion preference (#93).
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.addInitScript(installEarthCameraProbe, '.orbital-disc');
      await installClock(page);
      await page.goto('/#orbit/probability');
      await expect(page.locator('.orbital-disc canvas')).toBeVisible();
      await expect(page.locator('.orbital-field')).toHaveAttribute('data-playing', 'true');
      const samples = () => page.evaluate(() => window.__earthCamera);
      // The probe only keeps an angle the painter really took: no samples means the renderer changed, see the helper.
      await advanceUntil(page, async () => (await samples()).length >= 2);
      const first = (await samples()).at(-1);
      await advance(page, 3000, 100); // 3 s of page time; nothing touches the page
      const last = (await samples()).at(-1);
      await info.attach('earth-camera', { body: JSON.stringify({ first, last }), contentType: 'application/json' });
      expect(last.at - first.at, 'the Earth kept drawing through the 3 s').toBeGreaterThanOrEqual(2900);
      // 1.6° a second: about 0.084 rad in 3 s.
      expect(last.angle - first.angle, 'the camera angle advanced').toBeGreaterThan(0.01);
    });
  }
});

const SHOT_VIEWPORT = { width: 1366, height: 768 };
// One station from each of three orbits: urn (orbit I, formulas and the urn), the Distribution Explorer (orbit II,
// charts and readouts), the CLT (orbit III, a chart and the ridge). Orbit IV is in its scene shot.
const SHOT_STATIONS = ['urn', 'distribution', 'clt'];
const shots = [
  ...orbits.map((o) => ({ name: `home-${o.id}.png`, route: `/#orbit/${o.id}`, station: null })),
  ...SHOT_STATIONS.map((id) => ({ name: `station-${id}.png`, route: `/#station/${id}?seed=95`, station: stations.find((s) => s.id === id) })),
];
// The one part of a station paced by real time rather than the page clock: the autoplay progress follows the worker's
// compute time (tickDelay). Reduced motion stops autoplay, so it should hold still; it is masked all the same.
const STILL_ANIMATED = ['.autoplay-progress'];

/**
 * After the web fonts load, the globe's satellite sprites are redrawn (orbital-atmosphere.ts), but under reduced motion
 * the globe draws only on a resize: a one-pixel resize and back makes it draw with the loaded font, so the shot does not
 * depend on whether the font arrived before the first frame.
 */
async function settleFonts(page) {
  await page.evaluate(async () => {
    await Promise.all(['400 9px "IBM Plex Mono"', '500 9.5px "IBM Plex Mono"', '500 6.8px "IBM Plex Mono"'].map((f) => document.fonts.load(f)));
    await document.fonts.ready;
  });
  const globe = page.locator('.orbital-disc canvas');
  const frames = () => globe.evaluate((el) => el.__frames ?? 0);
  for (const size of [{ ...SHOT_VIEWPORT, width: SHOT_VIEWPORT.width - 1 }, SHOT_VIEWPORT]) {
    const before = await frames();
    await page.setViewportSize(size);
    // A globe that does not redraw is not this test's failure: the comparison below shows what it drew.
    await advanceUntil(page, async () => (await frames()) > before, { step: 16, timeout: 5000 }).catch(() => {
      test.info().annotations.push({ type: 'note', description: `the globe did not redraw after the resize to ${sizeOf(size)}` });
    });
  }
  await advance(page, 400, 16);
}

test.describe('screenshot baseline (#95)', () => {
  test.use({ viewport: SHOT_VIEWPORT });
  for (const shot of shots) {
    test(`${shot.name.replace('.png', '')} matches its ${sizeOf(SHOT_VIEWPORT)} baseline`, { tag: '@screenshot' }, async ({ page }) => {
      const info = test.info();
      const missing = !existsSync(info.snapshotPath(shot.name, { kind: 'screenshot' }));
      test.skip(missing && !['all', 'changed', 'missing'].includes(info.config.updateSnapshots),
        `no ${shot.name} baseline for this platform yet: run \`npm run e2e:baseline\` on Linux and commit it`);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await installClock(page);
      await page.goto(shot.route);
      await shown(page, page.locator('.orbital-field'));
      await advanceUntil(page, async () => (await page.locator('.orbital-lab').getAttribute('data-intro')) === 'false');
      if (shot.station) {
        const dock = page.getByTestId('station-dock');
        await shown(page, dock);
        await shown(page, readyLocator(dock, shot.station));
      }
      await advance(page, 2000, 100); // any finite reveal ends
      await settleFonts(page);
      await expect(page).toHaveScreenshot(shot.name, {
        animations: 'disabled',
        caret: 'hide',
        scale: 'css',
        mask: STILL_ANIMATED.map((selector) => page.locator(selector)),
        // About 1 500 px of the 1 049 088 may differ (anti-aliasing); a moved card, line or label is far more.
        maxDiffPixelRatio: 0.0015,
      });
    });
  }
});
