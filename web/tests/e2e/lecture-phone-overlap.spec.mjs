// On a phone whose browser bars leave 390x664, the lecture text and the step buttons lay on top of the figure and of
// the portrait cards, and captions that share a line of a chart ran over each other or were cut at its right edge.
// The steps below had these defects or came later (6/4-6/13); the spec opens them in both languages (desktop project, its own touch viewport).
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });

const steps = ['4/6', '5/1', '6/4', '6/5', '6/6', '6/7', '6/8', '6/11', '6/12', '6/13', '6/14', '7/2', '7/4', '7/5', '8/6', '9/1', '10/4', '10/9', '11/3', '12/2', '12/8'];

for (const lang of ['en', 'ru']) {
  test(`(${lang}) on a phone nothing in a lecture step lies on top of something else`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((value) => localStorage.setItem('statum-lab:lang', value), lang);
    for (const step of steps) {
      await page.goto('/');
      await page.goto(`/#lecture/${step}`);
      await expect(page.locator('.story-figure .figure-label').first()).toBeVisible();
      // the slowest captions (means of the finished simulation) appear with the settled picture
      await expect.poll(() => page.evaluate(problems), { message: `lecture ${step}`, timeout: 6_000 }).toEqual([]);
      await page.waitForTimeout(400);
      expect(await page.evaluate(problems), `lecture ${step}, settled`).toEqual([]);
    }
  });
}

/** Runs in the page: what overlaps or is cut, as readable lines. */
function problems() {
  const found = [];
  const rect = (el) => el.getBoundingClientRect();
  const common = (a, b) => [Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)];
  const name = (el) => el.textContent.trim().replace(/\s+/g, ' ').slice(0, 30);
  const parts = ['.story-figure', '.scientist-cards', '.story-text', '.story-foot'].map((s) => [s, document.querySelector(s)]).filter(([, el]) => el);
  parts.forEach(([a, elA], i) => parts.slice(i + 1).forEach(([b, elB]) => {
    if (elA.contains(elB)) return;
    const [w, h] = common(rect(elA), rect(elB));
    if (w > 1 && h > 1) found.push(`${a} and ${b} overlap by ${Math.round(h)} px`);
  }));
  const frame = rect(document.querySelector('.story-figure'));
  // One-letter marks (a, σ²) stand on the axis by design.
  const labels = [...document.querySelectorAll('.story-figure .figure-label:not(.figure-mark), .story-figure .lln-count')]
    .filter((el) => rect(el).width > 2 && Number(getComputedStyle(el).opacity) > 0.15 && name(el));
  labels.forEach((el, i) => {
    if (rect(el).right > frame.right + 1) found.push(`"${name(el)}" is cut at the right edge`);
    if (rect(el).bottom > frame.bottom + 6) found.push(`"${name(el)}" is cut at the bottom`);
    for (const other of labels.slice(i + 1)) {
      const [w, h] = common(rect(el), rect(other));
      if (w > 10 && h > 6) found.push(`"${name(el)}" × "${name(other)}" ${Math.round(w)}×${Math.round(h)}`);
    }
  });
  return found;
}
