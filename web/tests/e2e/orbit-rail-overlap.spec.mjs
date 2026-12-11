import { expect, test } from '@playwright/test';

// #520: on short desktop viewports (a laptop at 125% browser zoom) the three station cards on each rail must not
// cover each other and must stay between the top HUD and the bottom console; tall screens keep the card summary.

const shortSizes = [
  [1280, 560],
  [1366, 640],
  [1024, 600],
  [1600, 700],
];
const tallSizes = [
  [1920, 1080],
  [1440, 900],
];
const screens = ['/', '/#orbit/probability', '/#orbit/variables', '/#orbit/limits', '/#orbit/statistics'];

async function open(page, lang, path) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((value) => {
    localStorage.setItem('statum-lab:lang', value);
    localStorage.setItem('statum-lab:first-visit-done', '1');
  }, lang);
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
  await expect(page.locator('.orbit-node .orbit-preview').first()).toBeVisible();
  // Let fonts and the rails settle before measuring.
  await page.evaluate(() => document.fonts.ready);
}

/** Card, name and HUD boxes, measured in one pass. */
function measure(page) {
  return page.evaluate(() => {
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    };
    const cards = [...document.querySelectorAll('.orbit-node')].map((node) => {
      const card = node.querySelector('.orbit-preview');
      const label = card.querySelector('.orbit-preview-label');
      return {
        id: node.dataset.orbitId,
        side: node.dataset.side,
        card: box(card),
        label: box(label),
        labelText: label.textContent,
        labelClipped: label.scrollWidth > label.clientWidth + 1 || label.scrollHeight > label.clientHeight + 1,
      };
    });
    return {
      cards,
      hudTop: box(document.querySelector('.orbital-lab .lab-bar')).bottom,
      hudBottom: box(document.querySelector('.orbital-lab .orbit-console')).top,
    };
  });
}

const intersects = (a, b) => a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5 && a.left < b.right - 0.5 && b.left < a.right - 0.5;
const inside = (inner, outer) =>
  inner.top >= outer.top - 0.5 && inner.bottom <= outer.bottom + 0.5 && inner.left >= outer.left - 0.5 && inner.right <= outer.right + 0.5;

for (const [width, height] of shortSizes) {
  test.describe(`rails at ${width}x${height}`, () => {
    test.use({ viewport: { width, height } });
    for (const lang of ['en', 'ru']) {
      test(`(${lang}) cards on a rail do not overlap, stay between the HUD bars and show their names`, async ({ page }) => {
        for (const path of screens) {
          await open(page, lang, path);
          const { cards, hudTop, hudBottom } = await measure(page);
          expect(cards.length, `${path}: station cards`).toBeGreaterThan(0);
          for (const card of cards) {
            expect(card.card.top, `${path} ${card.id}: below the top HUD`).toBeGreaterThanOrEqual(hudTop - 0.5);
            expect(card.card.bottom, `${path} ${card.id}: above the console`).toBeLessThanOrEqual(hudBottom + 0.5);
            // The name is fully visible: not clipped, inside its own card, not covered by another card.
            expect(card.labelText.trim().length, `${path} ${card.id}: name`).toBeGreaterThan(0);
            expect(card.labelClipped, `${path} ${card.id}: name clipped`).toBe(false);
            expect(inside(card.label, card.card), `${path} ${card.id}: name inside its card`).toBe(true);
            for (const other of cards) {
              if (other === card) continue;
              if (other.side === card.side)
                expect(intersects(card.card, other.card), `${path}: ${card.id} overlaps ${other.id}`).toBe(false);
              expect(intersects(card.label, other.card), `${path}: ${other.id} covers the name of ${card.id}`).toBe(false);
            }
          }
        }
      });
    }
  });
}

for (const [width, height] of tallSizes) {
  test.describe(`rails at ${width}x${height}`, () => {
    test.use({ viewport: { width, height } });
    test('the home keeps the card summary on a tall screen', async ({ page }) => {
      await open(page, 'en', '/');
      const summaries = page.locator('.orbit-node .station-card-summary');
      expect(await summaries.count()).toBeGreaterThan(0);
      for (const summary of await summaries.all()) {
        await expect(summary).toBeVisible();
        expect((await summary.innerText()).trim().length).toBeGreaterThan(0);
        const height = await summary.evaluate((el) => el.getBoundingClientRect().height);
        // At least one full line of 12 px text.
        expect(height).toBeGreaterThanOrEqual(14);
      }
    });
  });
}
