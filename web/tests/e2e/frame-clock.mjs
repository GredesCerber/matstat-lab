import { expect } from '@playwright/test';

// A controlled clock for the timing specs (#340). Wall-clock sleeps measure how busy the machine is, not the
// product: under the parallel run a 2 s sleep holds fewer animation frames than on an idle laptop. Here the page's
// clock (Date, performance.now, setTimeout, requestAnimationFrame) is installed and stopped
// before the page loads; from then on time only moves when a spec advances it, in 16 ms animation frames. A
// budget is then checked over a number of frames, and the specs wait for a settled state (a counter that has
// stopped moving, a caption that has gone) by advancing the clock until it holds, not by sleeping.
//
// Not faked, on purpose: the page's own rendering (React commits, IntersectionObserver, layout) and the kernel
// worker still run in real time between two steps, so every step gives them a real turn.

/**
 * Call before `page.goto`: installs the fake clock and stops it at once, so a page never sees time pass on its own.
 * The stop holds across navigations of the page (a reload, `about:blank` and back).
 */
export async function installClock(page) {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
}

/**
 * Moves the page's clock forward by `ms`. By default in one go (the page's animation frames still fire every
 * 16 ms of page time inside it); pass a `step` to hand the page a real turn after every `step` ms, which a spec needs
 * when it counts React commits.
 */
export async function advance(page, ms, step = ms) {
  for (let left = ms; left > 0; left -= step) await page.clock.runFor(Math.min(step, left));
}

/**
 * Moves the clock by as many animation frames as a 60 Hz display shows in `ms`. The fake clock ticks every 16 ms, a
 * display every 16.67 ms; a rate budget written as "n frames in 5 s" holds for the display, so a rate is counted
 * over the display's frames and not over a span of page time that is 4 % longer.
 */
export const advanceDisplay = (page, ms, step) => advance(page, Math.round((ms * 60) / 1000) * 16, step);

/** Advances the clock until `check()` returns true, with the real-time budget of the expect timeout. */
export async function advanceUntil(page, check, { step = 100, timeout } = {}) {
  await expect.poll(async () => {
    await advance(page, step);
    return Boolean(await check());
  }, { intervals: [20], timeout }).toBe(true);
}

/**
 * Waits for a counter to stop: advances the clock by `window` ms at a time until `read()` is the same before and
 * after one window. A loop that is still running moves the counter at every window, so this is the settled state.
 */
export async function settled(page, read, { window = 320, timeout } = {}) {
  await expect.poll(async () => {
    const before = await read();
    await advance(page, window);
    return (await read()) - before;
  }, { intervals: [20], timeout }).toBe(0);
}

/**
 * Clicks a locator while the clock is stopped. Playwright's own scroll-into-view and stability checks wait for
 * animation frames of the page, which never come on a stopped clock, so the clock is moved a frame at a time until
 * the click has gone through.
 */
export async function click(page, locator) {
  let done = false;
  const clicked = locator.click().finally(() => { done = true; });
  clicked.catch(() => {});
  while (!done) await advance(page, 16);
  await clicked;
}

/**
 * Waits for a lazily loaded part of the page to be on screen. The station UI and the lecture player load on demand and
 * mount behind a Suspense fallback whose timers belong to the page's clock, so the clock moves until the locator
 * resolves (#344).
 */
export async function shown(page, locator) {
  await advanceUntil(page, async () => (await locator.count()) > 0, { timeout: 90_000 });
  await expect(locator.first()).toBeVisible();
}
