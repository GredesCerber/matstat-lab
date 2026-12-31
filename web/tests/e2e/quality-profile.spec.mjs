import { expect, test } from '@playwright/test';
import { advance, advanceDisplay, advanceUntil, installClock } from './frame-clock.mjs';

// #197: one device quality profile (src/app/quality.ts). `?quality=low|medium|high` forces a level and keeps it in
// localStorage; without it the level is detected from the device and may step down once when frames are slow.
// playwright.config.ts stores `statum-lab:quality=high` for every spec; the tests here that check detection or the
// step-down clear it before the app reads it. Frame rates are counted on the controlled clock (frame-clock.mjs):
// page time moves in 16 ms animation frames, so a 33 ms frame gap draws every third of them.
test.describe.configure({ timeout: 120_000 });

const globe = (page) => page.locator('.orbital-disc canvas');
const figure = (page) => page.locator('.story-figure canvas.figure-canvas');
const frames = (canvas) => canvas.evaluate((el) => el.__frames ?? 0);
/** Backing-store pixels per CSS pixel of a canvas: its drawn DPR. The layout width: the globe scales up from 0.9 as it appears. */
const dprOf = (canvas) => canvas.evaluate((el) => el.width / Math.max(1, el.offsetWidth));
/** Every element (and pseudo-element) whose computed backdrop-filter is not `none`. */
const blurred = (page) =>
  page.evaluate(() => {
    const found = [];
    for (const el of document.querySelectorAll('*'))
      for (const pseudo of [null, '::before', '::after']) {
        const value = getComputedStyle(el, pseudo).backdropFilter;
        if (value && value !== 'none') found.push(`${el.tagName.toLowerCase()}.${el.className}${pseudo ?? ''}: ${value}`);
      }
    return found;
  });
/** Frames drawn over `ms` of a 60 Hz display (see frame-clock.mjs). */
async function drawnOver(page, canvas, ms) {
  const a = await frames(canvas);
  await advanceDisplay(page, ms);
  return (await frames(canvas)) - a;
}
/** Detection, not the config's stored level: the stored level is removed before the app reads it, on every load. */
const detect = (page, { cores = 16, memory = 8 } = {}) =>
  page.addInitScript(([c, m]) => {
    localStorage.removeItem('statum-lab:quality');
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => c });
    Object.defineProperty(navigator, 'deviceMemory', { get: () => m });
  }, [cores, memory]);

test.describe('at level low', () => {
  // A DPR 2 screen, so the cap shows: high would draw these canvases at up to 2 backing pixels per CSS pixel.
  test.use({ deviceScaleFactor: 2, viewport: { width: 1440, height: 900 } });

  test('#197 at ?quality=low the scene, a station and a lecture figure draw at DPR 1, 30 fps at most, with no backdrop-filter, and still move', async ({ page }) => {
    await installClock(page);
    await page.goto('/?quality=low');
    await advanceUntil(page, async () => (await globe(page).count()) > 0 && (await frames(globe(page))) > 3, { timeout: 90_000 });
    expect(await page.evaluate(() => document.documentElement.dataset.quality)).toBe('low');
    expect(await page.evaluate(() => localStorage.getItem('statum-lab:quality'))).toBe('low');

    // The scene: the Earth turns at a lower rate and resolution, never stops (#94).
    expect(await dprOf(globe(page))).toBeLessThanOrEqual(1.01);
    const sceneFrames = await drawnOver(page, globe(page), 1000);
    expect(sceneFrames).toBeGreaterThan(0);
    expect(sceneFrames).toBeLessThanOrEqual(30);
    expect(await blurred(page)).toEqual([]);

    // A station: the 3D surface's canvas is capped at DPR 1 and the surface keeps turning.
    await page.goto('/#station/scatter?seed=7&rho=0.6');
    const surface = page.locator('svg.surface-svg');
    await advanceUntil(page, async () => (await surface.count()) > 0, { timeout: 90_000 });
    await advance(page, 200);
    expect(await dprOf(page.locator('canvas.surface-canvas'))).toBeLessThanOrEqual(1.01);
    const yaw = await surface.getAttribute('data-yaw');
    await advanceUntil(page, async () => (await surface.getAttribute('data-yaw')) !== yaw);
    expect(await blurred(page)).toEqual([]);

    // A lecture figure: DPR 1, a 33 ms frame gap at least (every third 16 ms frame here), and still animated.
    await page.goto('/#lecture/4/3');
    await advanceUntil(page, async () => (await figure(page).count()) > 0 && (await frames(figure(page))) > 3, { timeout: 90_000 });
    expect(await dprOf(figure(page))).toBeLessThanOrEqual(1.01);
    const figureFrames = await drawnOver(page, figure(page), 1000);
    expect(figureFrames).toBeGreaterThan(0);
    expect(figureFrames).toBeLessThanOrEqual(30);
    expect(await blurred(page)).toEqual([]);
  });

  test('#197 at ?quality=high the same canvases use the screen DPR up to 2, and the lecture panels keep their blur', async ({ page }) => {
    await installClock(page);
    await page.goto('/?quality=high#lecture/4/3');
    await advanceUntil(page, async () => (await figure(page).count()) > 0 && (await frames(figure(page))) > 3, { timeout: 90_000 });
    expect(await page.evaluate(() => document.documentElement.dataset.quality)).toBe('high');
    expect(await dprOf(figure(page))).toBeGreaterThan(1.9);
    expect((await blurred(page)).length).toBeGreaterThan(0);
  });
});

test('#197 the darts figure draws a third of the newest darts at low, and its estimate is the same as at high', async ({ browser }) => {
  // Reduced motion throws all 4000 darts at once (seed 404), so both levels show the same finished experiment.
  const counts = {};
  for (const level of ['high', 'low']) {
    const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    // Counts the 2.2 px dart squares of each figure frame: the figure loop clears the canvas before every frame.
    await page.addInitScript(() => {
      localStorage.setItem('statum-lab:lang', 'en');
      const proto = CanvasRenderingContext2D.prototype, fill = proto.fillRect, clear = proto.clearRect;
      proto.fillRect = function (x, y, w, h) {
        if (w === 2.2 && h === 2.2) this.canvas.__dotsNow = (this.canvas.__dotsNow ?? 0) + 1;
        return fill.call(this, x, y, w, h);
      };
      proto.clearRect = function (...args) {
        this.canvas.__dots = Math.max(this.canvas.__dots ?? 0, this.canvas.__dotsNow ?? 0);
        this.canvas.__dotsNow = 0;
        return clear.apply(this, args);
      };
    });
    await page.goto(`/?quality=${level}#lecture/4/3`);
    await expect(page.getByTestId('story-beat')).toHaveText('Probability is area');
    const pihat = page.locator('[data-step="3"]').getByTestId('live-formula').nth(1).locator('[data-v="pihat"][data-role="res"]');
    await expect(pihat).toHaveText('3.125');
    const dots = () => figure(page).evaluate((el) => Math.max(el.__dots ?? 0, el.__dotsNow ?? 0));
    await expect.poll(dots).toBeGreaterThan(0);
    counts[level] = await dots();
    await context.close();
  }
  expect(counts.high).toBe(2500); // SHOW_DARTS in geo-darts.tsx
  expect(counts.low).toBe(875); // 2500 × particleScale 0.35
});

test('#197 a forced level is kept for later visits; ?quality=auto forgets it', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 16 });
    Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 });
  });
  await page.goto('/#orbit/limits?quality=medium');
  await expect(page.locator('html')).toHaveAttribute('data-quality', 'medium');
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-quality', 'medium');
  expect(await page.evaluate(() => localStorage.getItem('statum-lab:quality'))).toBe('medium');
  await page.goto('/?quality=auto');
  await expect(page.locator('html')).toHaveAttribute('data-quality', 'high');
  expect(await page.evaluate(() => localStorage.getItem('statum-lab:quality'))).toBeNull();
});

test('#197 without a forced level the device picks it: 2 GB of memory is low, 4 cores medium, a 16-core desktop high', async ({ browser }) => {
  for (const [device, level] of [[{ cores: 16, memory: 2 }, 'low'], [{ cores: 4, memory: 8 }, 'medium'], [{ cores: 16, memory: 8 }, 'high']]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await detect(page, device);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-quality', level);
    await context.close();
  }
});

test('#197 slow frames step the level down once in the session, never back up, with a console line in the dev build', async ({ page }) => {
  const lines = [];
  page.on('console', (message) => lines.push(message.text()));
  await detect(page);
  await installClock(page);
  await page.goto('/');
  await advanceUntil(page, async () => (await globe(page).count()) > 0 && (await frames(globe(page))) > 3, { timeout: 90_000 });
  await expect(page.locator('html')).toHaveAttribute('data-quality', 'high');

  // Every animation frame now reports a time 3× the page clock: 48 ms between frames, a slow machine.
  await page.evaluate(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => raf((now) => cb(now * 3));
  });
  await advanceUntil(page, async () => (await page.locator('html').getAttribute('data-quality')) === 'medium');
  expect(lines.filter((line) => line.includes('[quality]'))).toHaveLength(1);
  expect(lines.find((line) => line.includes('[quality]'))).toContain('high → medium');
  expect(await page.evaluate(() => sessionStorage.getItem('statum-lab:quality-stepped'))).toBe('medium');

  // Still slow: no second step. The Earth keeps turning.
  await advance(page, 6000);
  await expect(page.locator('html')).toHaveAttribute('data-quality', 'medium');
  expect(await drawnOver(page, globe(page), 1000)).toBeGreaterThan(0);
  expect(lines.filter((line) => line.includes('[quality]'))).toHaveLength(1);
});
