import { expect, test } from '@playwright/test';

// #398: a formula strip in the lecture scene must not clip its right end silently. Either the whole formula fits the
// box, or the strip shows a visible horizontal scroll bar (class live-formula--scroll).
const LECTURES = [4, 5, 6, 7, 8, 9, 10, 11, 12];
const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
];
const LANGUAGES = [
  { name: 'English', query: '?lang=en' },
  { name: 'Russian', query: '?lang=ru' },
];

// Strips in the open step that are clipped and do not show a visible scroll bar.
async function silentlyClipped(page) {
  return page.locator('[data-testid="lecture-player"] .live-formula').evaluateAll((els) =>
    els
      .map((el) => ({
        text: el.textContent.trim().slice(0, 80),
        clipped: el.scrollWidth > el.clientWidth,
        affordance: el.classList.contains('live-formula--scroll') && getComputedStyle(el).scrollbarWidth !== 'none',
      }))
      .filter((r) => r.clipped && !r.affordance),
  );
}

// The lecture scene is one scrolling story: every step's strips are laid out, so one load checks them all.
for (const { width, height } of VIEWPORTS) {
  for (const { name, query } of LANGUAGES) {
    test.describe(`${name} at ${width}x${height}`, () => {
      test.use({ viewport: { width, height } });

      for (const lecture of LECTURES) {
        test(`lecture ${lecture}: every formula strip fits or shows a scroll bar`, async ({ page }) => {
          await page.goto(`/${query}#lecture/${lecture}/1`);
          await expect(page.getByTestId('lecture-player')).toBeVisible();
          await expect(async () => {
            expect(await silentlyClipped(page), `lecture ${lecture}`).toEqual([]);
          }).toPass({ timeout: 4000 });
        });
      }
    });
  }
}

test.describe('the strips named in #398', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  for (const { name, query } of LANGUAGES) {
    test(`lecture 6 step 2 shows the full D(X) definition and x_1 value (${name})`, async ({ page }) => {
      await page.goto(`/${query}#lecture/6/2`);
      const strips = page.locator('[data-testid="lecture-player"] [data-step="2"] .live-formula');
      await expect(strips).toHaveCount(2);
      const dx = strips.nth(0).locator('.katex-html');
      const x1 = strips.nth(1).locator('.katex-html');
      // The visible rendering reaches the result of D(X) and the value of x_1.
      await expect(dx).toContainText(/p[\s\u200b]*i[\s\u200b]*=[\s\u200b]*[\d.,]*\d\s*$/);
      await expect(x1).toContainText(/x[\s\u200b]*1[\s\u200b]*=[\s\u200b]*[−-]?\d/);
      expect(await strips.evaluateAll((els) => els.every((el) => el.scrollWidth <= el.clientWidth || el.classList.contains('live-formula--scroll')))).toBe(true);
    });

    test(`lecture 8 step 1 shows the full sigma = sqrt(DX) = 1 value (${name})`, async ({ page }) => {
      await page.goto(`/${query}#lecture/8/1`);
      const strip = page.locator('[data-testid="lecture-player"] [data-step="1"] .live-formula').first();
      await expect(strip.locator('.katex-html')).toContainText(/=[\s\u200b]*\d\s*$/);
      expect(await strip.evaluate((el) => el.scrollWidth <= el.clientWidth || el.classList.contains('live-formula--scroll'))).toBe(true);
    });
  }
});
