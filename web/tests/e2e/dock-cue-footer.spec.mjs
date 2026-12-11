// #497: the scroll cue is a footer below the scrolling dock body, display formulas are not clipped at the fullscreen
// sizes, and the home-card summaries are clamped to two lines with the full text kept in the name and the station.
import { expect, test } from '@playwright/test';

const fullscreen = [
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
  { width: 3840, height: 2160 },
];
// The stations whose display formulas lost 2-6 px of a fraction on main e86f4a3 (recorded in #497).
const formulaStations = ['urn', 'events', 'bayes-tree', 'darts', 'bernoulli', 'distribution', 'fit'];

async function openDock(page, hash, testId) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(hash);
  const dock = page.getByTestId(testId);
  await expect(dock).toBeVisible();
  const body = dock.locator('.scene-dock-body');
  await expect.poll(() => body.evaluate((el) => el.scrollHeight)).toBeGreaterThan(0);
  return { dock, body };
}

async function expectFooterCue(dock, body) {
  await expect.poll(() => body.evaluate((el) => el.scrollHeight - el.clientHeight > 4)).toBe(true);
  const cue = dock.getByTestId('scene-dock-cue');
  await expect(cue).toBeVisible();
  const geometry = await dock.evaluate((el) => {
    const b = el.querySelector('.scene-dock-body').getBoundingClientRect();
    const c = el.querySelector('[data-testid="scene-dock-cue"]').getBoundingClientRect();
    const d = el.getBoundingClientRect();
    // Nothing of the scrolling body is drawn where the cue is (the cue itself ignores the pointer, so hit-testing
    // returns what lies under it: that must not be panel content).
    const hit = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2);
    const body = el.querySelector('.scene-dock-body');
    return { bodyBottom: b.bottom, cueTop: c.top, cueBottom: c.bottom, cueHeight: c.height, dockBottom: d.bottom, onCue: !hit || !body.contains(hit) };
  });
  // The cue begins at or below the bottom of the scrolling body: it covers no text or control.
  expect(geometry.cueTop).toBeGreaterThanOrEqual(geometry.bodyBottom - 0.5);
  expect(geometry.cueBottom).toBeLessThanOrEqual(geometry.dockBottom + 0.5);
  expect(geometry.cueHeight).toBeGreaterThan(0);
  expect(geometry.cueHeight).toBeLessThanOrEqual(48);
  expect(geometry.onCue).toBe(true);
  // Reaching the end of the content retires the cue.
  await expect(async () => {
    await body.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await expect(cue).toBeHidden({ timeout: 500 });
  }).toPass();
}

test.describe('the scroll cue is a dock footer', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('on a station', async ({ page }) => {
    const { dock, body } = await openDock(page, '/#station/fit', 'station-dock');
    await expectFooterCue(dock, body);
  });

  // A lecture player lays itself out to fit its dock (the story text scrolls inside it) and shows no cue at any size;
  // the lecture list is the lecture dock that runs past its edge at 1366x768.
  test('on a lecture', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    const { dock, body } = await openDock(page, '/#lectures', 'drawer-lectures');
    await expectFooterCue(dock, body);
  });

  test('the last line above the cue stays readable: the body bottom is the visible end of the content', async ({ page }) => {
    const { dock, body } = await openDock(page, '/#station/fit', 'station-dock');
    await expect(dock.getByTestId('scene-dock-cue')).toBeVisible();
    // The cue is not positioned over the body: it is a normal flex item after it.
    const position = await dock.getByTestId('scene-dock-cue').evaluate((el) => getComputedStyle(el).position);
    expect(position).toBe('static');
    // A text element whose box ends at the body's bottom edge is fully drawn (not covered by any overlay).
    const covered = await body.evaluate((el) => {
      const b = el.getBoundingClientRect();
      const out = [];
      for (const node of el.querySelectorAll('*')) {
        if (node.childElementCount || !node.textContent.trim()) continue;
        const r = node.getBoundingClientRect();
        if (!r.height || r.bottom <= b.bottom - 30 || r.top >= b.bottom) continue;
        const hit = document.elementFromPoint(r.left + Math.min(r.width / 2, 4), Math.max(r.top, Math.min(r.bottom, b.bottom) - 2));
        if (hit && !el.contains(hit)) out.push(node.textContent.trim().slice(0, 40));
      }
      return out;
    });
    expect(covered).toEqual([]);
  });
});

for (const viewport of fullscreen) {
  test(`display formulas are whole at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(viewport);
    for (const id of formulaStations) {
      const { dock } = await openDock(page, `/#station/${id}`, 'station-dock');
      const rows = dock.locator('.tex-display');
      await expect(rows.first(), `${id} shows a display formula`).toBeAttached();
      // KaTeX lays out after the font loads; measure once fonts are ready.
      await page.evaluate(() => document.fonts.ready);
      const clipped = await rows.evaluateAll((list) => list
        .filter((el) => getComputedStyle(el).overflowY !== 'visible' && el.scrollHeight - el.clientHeight > 1)
        .map((el) => `${el.textContent.trim().slice(0, 40)} (${el.scrollHeight - el.clientHeight}px)`));
      expect(clipped, `${id}: display formulas cut at the bottom`).toEqual([]);
    }
  });
}

test('home-card summaries show two lines and keep the full text in the name and the station', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  const cards = page.locator('a.station-card');
  await expect(cards.first()).toBeVisible();
  const card = cards.filter({ has: page.locator('.station-card-summary') }).first();
  const summary = card.locator('.station-card-summary');
  const lines = await summary.evaluate((el) => {
    const s = getComputedStyle(el);
    return { clamp: s.webkitLineClamp, lines: Math.round(el.clientHeight / parseFloat(s.lineHeight)) };
  });
  expect(lines.clamp).toBe('2');
  expect(lines.lines).toBeLessThanOrEqual(2);
  // The full summary (formulas as their plain reading) is part of the link's accessible name.
  const full = await summary.evaluate((el) => {
    const copy = el.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"], annotation').forEach((n) => n.remove());
    return copy.textContent.replace(/\s+/g, ' ').trim();
  });
  expect(full.length).toBeGreaterThan(20);
  const name = await card.evaluate((el) => {
    const copy = el.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"], annotation').forEach((n) => n.remove());
    return copy.textContent.replace(/\s+/g, ' ').trim();
  });
  expect(name).toContain(full);
  await expect(card).toHaveAccessibleName(new RegExp(full.slice(0, 30).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  // The opened station repeats the whole summary in its lead.
  const id = await card.getAttribute('data-station-id');
  await card.click();
  const lead = page.getByTestId('station-dock').locator('.scene-dock-lead');
  await expect(lead).toBeVisible();
  const leadText = await lead.evaluate((el) => {
    const copy = el.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"], annotation, .dock-lecture').forEach((n) => n.remove());
    return copy.textContent.replace(/\s+/g, ' ').trim();
  });
  expect(leadText, `station ${id}`).toBe(full);
});

test('on a 390x844 phone the explorer readouts start on the first screen above the cue', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem('statum-lab:lang', 'en'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/distribution?seed=17&law=2&lambda=0.5&n=256');
  const dock = page.getByTestId('station-dock');
  const table = dock.getByRole('table', { name: 'Readouts' });
  await expect(table).toBeVisible();
  const top = await table.evaluate((el) => el.getBoundingClientRect().top);
  const bodyBottom = await dock.locator('.scene-dock-body').evaluate((el) => el.getBoundingClientRect().bottom);
  expect(top).toBeLessThan(bodyBottom);
  await expect(table).toBeInViewport();
  await context.close();
});
