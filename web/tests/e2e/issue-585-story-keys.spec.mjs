import { expect, test } from '@playwright/test';

// #585: in a story lecture every ArrowDown moves exactly one step. scrollToStep sets the active step and starts a
// smooth scroll; the scroll handler used to set the step to one passed on the way, so the next key read a stale step.
// Motion is not reduced here: the smooth scroll is the thing under test.
const WALKS = 10;

/** Waits until the text column has stopped scrolling. */
async function settled(page) {
  await page.getByTestId('story-text').evaluate(
    (el) =>
      new Promise((resolve) => {
        let last = -1, still = 0;
        const tick = () => {
          still = el.scrollTop === last ? still + 1 : 0;
          last = el.scrollTop;
          if (still >= 10) resolve(undefined);
          else requestAnimationFrame(tick);
        };
        tick();
      }),
  );
}

/** Starts recording every value the step counter shows. */
const record = (page) =>
  page.evaluate(() => {
    const counter = document.querySelector('[data-testid="step-counter"]');
    const read = () => Number(counter.querySelector('b').textContent);
    window.__steps = [read()];
    new MutationObserver(() => {
      const v = read();
      if (window.__steps[window.__steps.length - 1] !== v) window.__steps.push(v);
    }).observe(counter, { childList: true, subtree: true, characterData: true });
  });

test('#585 L8: ArrowDown moves exactly one step each time, in repeated walks', async ({ page }) => {
  test.setTimeout(90_000); // ten walks with a smooth scroll at every step take about 30 s
  await page.setViewportSize({ width: 1440, height: 860 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/#lecture/8/1');
  const counter = page.getByTestId('step-counter');
  await expect(counter).toHaveText(/Step 1 \/ \d+/);
  const total = Number((await counter.textContent()).match(/\/\s*(\d+)/)[1]);
  expect(total).toBeGreaterThan(2);
  await settled(page);

  for (let walk = 1; walk <= WALKS; walk += 1) {
    await record(page);
    for (let step = 2; step <= total; step += 1) {
      await page.keyboard.press('ArrowDown');
      await expect(counter, `walk ${walk}: ArrowDown did not reach step ${step}`).toHaveText(new RegExp(`\\b${step}\\s*/\\s*${total}\\b`));
      await expect(page).toHaveURL(new RegExp(`#lecture/8/${step}(\\?|$)`));
    }
    await settled(page);
    const seen = await page.evaluate(() => window.__steps);
    expect(seen, `walk ${walk}: the active step went through other values`).toEqual(Array.from({ length: total }, (_, i) => i + 1));
    await expect(counter).toHaveText(new RegExp(`\\b${total}\\s*/\\s*${total}\\b`));
    // back to the start in one jump, then wait for the scroll to settle
    await page.keyboard.press('Home');
    await expect(counter).toHaveText(new RegExp(`\\b1\\s*/\\s*${total}\\b`));
    await settled(page);
    await expect(counter).toHaveText(new RegExp(`\\b1\\s*/\\s*${total}\\b`));
  }
});

test('#585 L8: scrolling by hand still moves the active step', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/#lecture/8/1');
  const counter = page.getByTestId('step-counter');
  await expect(counter).toHaveText(/Step 1 \//);
  // a key press starts a smooth scroll; a wheel turn in the middle of it hands control back to the reader
  await page.keyboard.press('ArrowDown');
  await page.getByTestId('story-text').hover();
  await page.mouse.wheel(0, 3000);
  await settled(page);
  const step = Number((await counter.locator('b').textContent()));
  const expected = await page.getByTestId('story-text').evaluate((el) => {
    const line = el.scrollTop + el.clientHeight * 0.38;
    let k = 1;
    el.querySelectorAll('[data-step]').forEach((s, i) => { if (s.offsetTop <= line) k = i + 1; });
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) k = el.querySelectorAll('[data-step]').length;
    return k;
  });
  expect(step).toBe(expected);
  expect(step).toBeGreaterThan(2);
});
