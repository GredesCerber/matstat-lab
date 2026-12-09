import { expect, test } from '@playwright/test';

// #452: lecture presenter mode (`?present=1`) scales with the screen. Lecture 8, step 6 has a live formula,
// a figure and scientist cards, so it exercises the text column, the formula, the figure and the rail.
const STEP = '/#lecture/8/6';

const measure = (page) =>
  page.evaluate(() => {
    const px = (el) => (el ? parseFloat(getComputedStyle(el).fontSize) : NaN);
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, width: r.width, height: r.height };
    };
    const story = document.querySelector('.story');
    const formula = document.querySelector('[data-testid="lecture-formula"] .katex') ?? document.querySelector('.katex');
    const figure = document.querySelector('.story-figure canvas') ?? document.querySelector('canvas.figure-canvas');
    return {
      present: document.documentElement.hasAttribute('data-present'),
      storyFont: px(story),
      formulaFont: px(formula),
      figureWidth: box(figure)?.width ?? NaN,
      figureHeight: box(figure)?.height ?? NaN,
      scrollWidth: document.scrollingElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      textRight: Math.max(...[...document.querySelectorAll('.story-text, .story-stage-title b, .scientist-cards')].map((el) => el.getBoundingClientRect().right)),
      viewport: window.innerWidth,
    };
  });

async function open(page, width, height, { present = true } = {}) {
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(present ? `${STEP}?present=1` : STEP);
  await expect(page.getByTestId('lecture-player')).toBeVisible();
  await expect(page.getByTestId('story-text')).toBeVisible();
  await expect(page.locator('canvas.figure-canvas, .story-figure canvas').first()).toBeVisible();
  // give the live formula and figure a moment to settle after first layout
  await page.waitForTimeout(300);
  return measure(page);
}

test('presenter mode at 2560x1440 makes the text, formula and figure larger than at 1440x900', async ({ page }) => {
  const laptop = await open(page, 1440, 900);
  expect(laptop.present).toBe(true);
  const big = await open(page, 2560, 1440);
  expect(big.present).toBe(true);

  expect(big.storyFont).toBeGreaterThan(laptop.storyFont);
  expect(big.formulaFont).toBeGreaterThan(laptop.formulaFont);
  // the figure fills its column: it is at least as large as on the laptop in both directions
  expect(big.figureWidth).toBeGreaterThan(laptop.figureWidth);
  expect(big.figureHeight).toBeGreaterThanOrEqual(laptop.figureHeight);
});

test('presenter mode at 1366x768 has no horizontal scroll and no text cut at the right edge', async ({ page }) => {
  const m = await open(page, 1366, 768);
  expect(m.present).toBe(true);
  expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth);
  expect(m.textRight).toBeLessThanOrEqual(m.viewport);
});

test('normal mode layout is unchanged: presenter rules apply only under ?present', async ({ page }) => {
  const normal = await open(page, 1440, 900, { present: false });
  const presenter = await open(page, 1440, 900, { present: true });
  expect(normal.present).toBe(false);
  // the presenter font is set only through html[data-present]; normal mode keeps its own size
  expect(normal.storyFont).not.toBe(presenter.storyFont);
  expect(normal.storyFont).toBeGreaterThan(0);
  expect(normal.scrollWidth).toBeLessThanOrEqual(normal.clientWidth);
});
