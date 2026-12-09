// #399: lecture 4 step 2 on a phone. The two bar labels must not run together, the overlap caption must show its
// full value inside the panel, and no lecture label may leave the panel at 360 px. Runs in English and Russian.
import { expect, test } from '@playwright/test';

const sizes = [
  [360, 800],
  [390, 844],
];

const LANG = { en: 'en', ru: 'ru' };

async function openStep2(browser, [width, height], lang) {
  const origin = 'http://127.0.0.1:' + (process.env.PORT ?? 4175);
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    // reduced motion throws all 4000 darts at once, so the bars and the caption show their settled values
    reducedMotion: 'reduce',
    storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: 'statum-lab:lang', value: lang }] }] },
  });
  const page = await context.newPage();
  await page.goto('/#lecture/4/2');
  const panel = page.locator('.story-figure').first();
  await expect(panel.locator('.figure--geo')).toBeVisible();
  await expect(panel.locator('.figure--geo [data-label="overlap"]')).toContainText(/0[.,]1\d/);
  return { context, page, panel };
}

// the gap between two boxes along the axis where they are apart; a negative value means they overlap
const gap = (a, b) => Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width), b.y - (a.y + a.height), a.y - (b.y + b.height));

for (const size of sizes) {
  for (const [name, lang] of Object.entries(LANG)) {
    test(`L4 step 2 at ${size[0]}x${size[1]} (${name}): bar labels are 8 px apart, the caption is whole, nothing leaves the panel`, async ({ browser }) => {
      const { context, page, panel } = await openStep2(browser, size, lang);
      try {
        const sum = await panel.locator('[data-label="sum"]').boundingBox();
        const union = await panel.locator('[data-label="union"]').boundingBox();
        expect(sum).not.toBeNull();
        expect(union).not.toBeNull();
        expect(gap(sum, union), 'the two bar labels do not overlap and are 8 px apart').toBeGreaterThanOrEqual(8);

        const caption = await panel.locator('[data-label="overlap"]').boundingBox();
        const frame = await panel.boundingBox();
        expect(caption.x, 'caption starts inside the panel').toBeGreaterThanOrEqual(frame.x);
        expect(caption.x + caption.width, 'caption ends inside the panel').toBeLessThanOrEqual(frame.x + frame.width + 0.5);
        const text = await panel.locator('[data-label="overlap"]').innerText();
        expect(text.replace(/\s+/g, ' ')).toMatch(name === 'ru' ? /перекрытие .*0,1\d/ : /overlap .*0\.1\d/);

        const outside = await panel.locator('.figure-label').evaluateAll((els, box) =>
          els.map((el) => el.textContent).filter((_, i) => {
            const r = els[i].getBoundingClientRect();
            return r.left < box.x - 0.5 || r.right > box.x + box.width + 0.5 || r.top < box.y - 0.5 || r.bottom > box.y + box.height + 0.5;
          }), frame);
        expect(outside, 'no label leaves the panel').toEqual([]);

        const page_ = await page.evaluate(() => ({ scrollWidth: document.scrollingElement.scrollWidth, viewport: window.innerWidth }));
        expect(page_.scrollWidth).toBeLessThanOrEqual(page_.viewport);
      } finally {
        await context.close();
      }
    });
  }
}
