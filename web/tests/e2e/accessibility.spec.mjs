import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { stations } from '../../src/app/stations/catalog.ts';

// Each visible station is independently reachable from an orbit.
test('scene and every visible station have no serious or critical axe violations', async ({ page }) => {
  test.setTimeout(240_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['/', ...stations.filter(s => !s.hidden).map(s => `/#station/${s.id}`)]) {
    await page.goto(path);
    if (path !== '/') {
      const dock = page.getByTestId('station-dock');
      await expect(dock).toBeVisible();
      await expect(dock.locator('.readouts, .method-value').first()).toBeVisible();
    }
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.filter(v => ['serious', 'critical'].includes(v.impact)), path).toEqual([]);
  }
});

test('kernel readout announces changes politely at most once per second', async ({ page }) => {
  await page.goto('/#station/contract-fixture?seed=7&n=2000&p=0.3');
  const dock = page.getByTestId('station-dock');
  const live = dock.locator('[data-testid="readout-announcement"]');
  await expect(live).toHaveAttribute('aria-live', 'polite');
  await expect(live).not.toBeEmpty();
  const changes = await live.evaluate(el => {
    window.readoutChanges = [];
    new MutationObserver(() => window.readoutChanges.push({ at: performance.now(), text: el.textContent })).observe(el, { childList: true, characterData: true, subtree: true });
    return true;
  });
  expect(changes).toBe(true);
  await page.waitForTimeout(4000);
  const updates = await page.evaluate(() => window.readoutChanges);
  expect(updates.length).toBeGreaterThan(0);
  for (let i = 1; i < updates.length; i++) expect(updates[i].at - updates[i - 1].at).toBeGreaterThanOrEqual(990);
  expect(updates.every(u => u.text.trim())).toBe(true);
});

test('typeset formulas expose MathML to assistive technology', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/bernoulli');
  const formulas = page.getByTestId('station-dock').locator('.katex');
  await expect(formulas.first()).toBeVisible();
  expect(await formulas.count()).toBeGreaterThan(0);
  expect(await formulas.evaluateAll(nodes => nodes.every(n => n.querySelector('.katex-mathml math') && n.querySelector('.katex-html[aria-hidden="true"]')))).toBe(true);
});

test('keyboard reaches scene station links and station controls with visible focus', async ({ page }) => {
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const orbit of ['probability', 'variables', 'limits', 'statistics']) {
    await page.goto(`/#orbit/${orbit}`);
    const links = page.locator('.orbital-nodes a');
    await expect(links.first()).toBeVisible();
    const remaining = new Set(await links.evaluateAll(nodes => nodes.map(n => n.getAttribute('href'))));
    for (let n = 0; n < 120 && remaining.size; n++) {
      await page.keyboard.press('Tab');
      const active = page.locator(':focus');
      const href = await active.getAttribute('href');
      if (remaining.delete(href)) {
        const focus = await active.evaluate(el => { const s = getComputedStyle(el); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 || s.boxShadow !== 'none'; });
        expect(focus, href).toBe(true);
      }
    }
    expect([...remaining], orbit).toEqual([]);
  }
  await page.goto('/#station/contract-fixture?seed=7');
  const dock = page.getByTestId('station-dock');
  await expect(dock.locator('.readouts')).toBeVisible();
  const required = dock.locator('input:visible, button[aria-label="Play the experiment"]:visible');
  const count = await required.count();
  expect(count).toBeGreaterThan(1);
  const visited = new Set();
  for (let n = 0; n < 160 && visited.size < count; n++) {
    await page.keyboard.press('Tab');
    const index = await required.evaluateAll(nodes => nodes.indexOf(document.activeElement));
    if (index >= 0) {
      visited.add(index);
      const focus = await page.locator(':focus').evaluate(el => { const s = getComputedStyle(el); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 || s.boxShadow !== 'none'; });
      expect(focus, `control ${index}`).toBe(true);
    }
  }
  expect(visited.size).toBe(count);
});

test('legacy convergence coalesces its changing main readout', async ({ page }) => {
  await page.goto('/#station/convergence');
  const value = page.locator('.method-value');
  const live = value.getByTestId('readout-announcement');
  await expect(live).toHaveAttribute('aria-live', 'polite');
  await expect(value).not.toHaveAttribute('aria-live', 'polite');
  await expect(live).not.toBeEmpty();
  await live.evaluate(el => {
    window.legacyChanges = [];
    new MutationObserver(() => window.legacyChanges.push(performance.now())).observe(el, { childList: true, characterData: true, subtree: true });
  });
  const play = page.getByRole('button', { name: 'Play the experiment' });
  if (await play.isVisible()) await play.click();
  await page.waitForTimeout(3000);
  const changes = await page.evaluate(() => window.legacyChanges);
  expect(changes.length).toBeGreaterThan(0);
  for (let i = 1; i < changes.length; i++) expect(changes[i] - changes[i - 1]).toBeGreaterThanOrEqual(990);
});

test('a visible station can be operated with keyboard under default motion', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/#station/bernoulli');
  const dock = page.getByTestId('station-dock');
  await expect(dock.locator('.readouts')).toBeVisible();
  const stop = dock.getByRole('button', { name: 'Stop the experiment' });
  const typed = dock.locator('input[type="text"]:visible').first();
  // The parameter chips (law, view...). Since #552 a view can put the Bernoulli series strip, itself a radiogroup, above
  // them, so the first radiogroup of the dock is not stable; the chips are the group this test operates.
  const group = dock.locator('.choice-chips[role="radiogroup"]').first();
  const choice = group.getByRole('radio').first();
  await expect(choice).toHaveAttribute('aria-checked', 'true');
  await expect(stop).toBeVisible();
  await expect(typed).toBeVisible();
  await expect(choice).toBeVisible();
  const targets = [stop, typed, choice];
  const found = new Set();
  for (let n = 0; n < 150 && found.size < targets.length; n++) {
    await page.keyboard.press('Tab');
    for (let i = 0; i < targets.length; i++) if (await targets[i].evaluate(el => el === document.activeElement)) found.add(i);
  }
  expect(found.size).toBe(targets.length);
  await typed.focus();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('50');
  await page.keyboard.press('Tab');
  await expect(typed).toHaveValue('50');
  await choice.focus();
  await page.keyboard.press('ArrowRight');
  await expect(choice).toHaveAttribute('aria-checked', 'false');
  await expect(group.getByRole('radio').nth(1)).toHaveAttribute('aria-checked', 'true');
  await stop.focus();
  await page.keyboard.press('Enter');
  await expect(dock.getByRole('button', { name: 'Play the experiment' })).toBeVisible();
});
