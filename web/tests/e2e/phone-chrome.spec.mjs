import { expect, test } from '@playwright/test';

// #336: on narrow screens the orbits keep their names, the header is one line and lectures have a step picker.
// Each check runs with a fine pointer and with touch, because the old phone rules were gated on `pointer: coarse`.
const SCREENS = [['820x1180', { width: 820, height: 1180 }], ['390x844', { width: 390, height: 844 }]];
const POINTERS = [['mouse', {}], ['touch', { hasTouch: true, isMobile: true }]];
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const [pointer, pointerUse] of POINTERS) {
  test.describe(`${pointer}`, () => {
    test.use(pointerUse);

    for (const [name, viewport] of SCREENS) {
      test(`every orbit shows its name at ${name}`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setViewportSize(viewport);
        await page.goto('/');
        const links = page.locator('.lab-bar .orbit-switch a');
        await expect(links).toHaveCount(4);
        for (const link of await links.all()) {
          await expect(link).toBeVisible();
          const shown = await link.evaluate((a) => [...a.querySelectorAll('span')].filter((s) => s.getClientRects().length > 0)
            .map((s) => (s.dataset.short ? getComputedStyle(s, '::after').content.replace(/^"|"$/g, '') : s.textContent)).join('').trim());
          expect(shown.length, `an orbit link shows more than its numeral: "${shown}"`).toBeGreaterThan(1);
          // The name must be painted: text with a zero font size or no width is not shown to anyone.
          const painted = await link.evaluate((el) => {
            const shown = [...el.querySelectorAll('span')].find((s) => s.getClientRects().length > 0 && getComputedStyle(s).display !== 'none');
            const box = shown.getBoundingClientRect();
            return { size: Number.parseFloat(getComputedStyle(shown).fontSize), width: box.width };
          });
          expect(painted.size, 'orbit name font size').toBeGreaterThanOrEqual(11);
          expect(painted.width, 'orbit name width').toBeGreaterThan(10);
          const box = await link.boundingBox();
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
        }
      });
    }

    test(`the header at 390x844 is one line, nothing wraps, secondary items sit in a labelled menu`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/');
      const bar = page.locator('.lab-bar');
      await expect(bar).toBeVisible();
      const info = await bar.evaluate((el) => {
        const items = [...el.querySelectorAll('a, button, strong, span')].filter((n) => n.getClientRects().length > 0);
        const rowTop = el.getBoundingClientRect().top;
        return {
          height: el.getBoundingClientRect().height,
          tall: items.filter((n) => n.getBoundingClientRect().height > el.getBoundingClientRect().height + 1).map((n) => n.textContent.trim()),
          rows: new Set(items.filter((n) => n.matches('a, button')).map((n) => Math.round((n.getBoundingClientRect().top + n.getBoundingClientRect().bottom) / 2 - rowTop))).size,
          right: Math.max(...items.map((n) => n.getBoundingClientRect().right)),
        };
      });
      expect((await bar.boundingBox()).width, 'the header spans the whole screen').toBeGreaterThanOrEqual(389);
      expect(info.height).toBeLessThanOrEqual(64);
      expect(info.tall).toEqual([]);
      expect(info.rows, 'the header items share one row').toBe(1);
      expect(info.right).toBeLessThanOrEqual(390);
      const menu = bar.getByRole('button', { name: /More/ });
      await expect(menu).toBeVisible();
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      await expect(bar.getByRole('link', { name: 'Sample record' })).toBeHidden();
      await menu.click();
      await expect(menu).toHaveAttribute('aria-expanded', 'true');
      await expect(bar.getByRole('link', { name: 'Sample record' })).toBeVisible();
      await expect(bar.getByRole('button', { name: /Переключить на русский/ })).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await page.keyboard.press('Escape');
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      await expect(bar.getByRole('link', { name: 'Sample record' })).toBeHidden();
    });

    test(`the Russian header at 360x800 stays on one line`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto('/');
      await page.locator('.lab-bar .lab-more').click();
      await page.getByRole('button', { name: /Переключить на русский/ }).click();
      const bar = page.locator('.lab-bar');
      await expect(bar.getByRole('link', { name: /Вероятность/ })).toBeVisible();
      const clipped = await bar.evaluate((el) => [...el.querySelectorAll('.orbit-switch a')].filter((a) => {
        const short = a.querySelector('.orbit-short');
        return short.scrollWidth > short.clientWidth + 1;
      }).map((a) => a.textContent));
      expect(clipped, 'a short orbit name is cut off').toEqual([]);
      expect((await bar.boundingBox()).height).toBeLessThanOrEqual(64);
    });

    test(`lecture 1 at 390x844 shows "Step 1 of N" with a control that opens the full step list`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/#lecture/1/1');
      const dock = page.getByTestId('lecture-dock');
      await expect(dock).toBeVisible();
      // The lecture has grown since the task was written (20 steps then): the count comes from the list itself.
      await expect(dock.locator('.lecture-steps-toggle')).toBeVisible();
      const total = await dock.locator('[data-step-option]').count();
      expect(total).toBeGreaterThanOrEqual(20);
      const picker = dock.getByRole('button', { name: new RegExp(`^Step 1 of ${total}`) });
      await expect(picker).toBeVisible();
      await expect(picker).toHaveAttribute('aria-expanded', 'false');
      await expect(dock.locator('[data-step-option]').first()).toBeHidden();
      await picker.click();
      await expect(picker).toHaveAttribute('aria-expanded', 'true');
      const options = dock.locator('[data-step-option]');
      await expect(options).toHaveCount(total);
      await expect(options.first()).toBeVisible();
      const clipped = await page.evaluate(() => [...document.querySelectorAll('[data-step-option]')]
        .filter((n) => n.getClientRects().length > 0)
        .filter((n) => { const r = n.getBoundingClientRect(); return r.left < -0.5 || r.right > innerWidth + 0.5 || n.scrollWidth > n.clientWidth + 1; }).length);
      expect(clipped, 'a step label is clipped by the viewport edge').toBe(0);
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      // Escape closes the list but not the lecture.
      await page.keyboard.press('Escape');
      await expect(picker).toHaveAttribute('aria-expanded', 'false');
      await expect(dock).toBeVisible();
      await picker.click();
      await options.nth(2).click();
      await expect(dock.getByRole('button', { name: new RegExp(`^Step 3 of ${total}`) })).toBeVisible();
      await expect(dock.getByRole('button', { name: new RegExp(`^Step 3 of ${total}`) })).toHaveAttribute('aria-expanded', 'false');
    });

    for (const [name, viewport] of SCREENS) {
      for (const [what, hash] of [['home', '/'], ['lecture 1', '/#lecture/1/1'], ['station', '/#station/clt']]) {
        test(`no horizontal page overflow on ${what} at ${name}`, async ({ page }) => {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.setViewportSize(viewport);
          await page.goto(hash);
          await page.waitForTimeout(400);
          expect(await overflow(page)).toBeLessThanOrEqual(0);
        });
      }
    }
  });
}
