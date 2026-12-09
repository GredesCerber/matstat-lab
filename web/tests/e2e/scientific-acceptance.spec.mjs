import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// #294: acceptance evidence for the scientific instrument. Home and the Distribution Explorer are walked through the
// core path (choose a model, edit n, pause, compare, reveal theory, return) at 1440x900 and 390x844, by keyboard for
// AC2, under reduced motion with 4x CPU throttling for AC3, and captured for AC4. Selectors follow the existing specs.

const desktop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };
const shotDir = fileURLToPath(new URL('../../test-results/scientific-acceptance-294/', import.meta.url));
mkdirSync(shotDir, { recursive: true });

const station = page => page.getByTestId('station-dock');
const explorerLink = page => page.locator('a[data-station-id="distribution"]');
const readoutsTable = page => station(page).getByRole('table', { name: 'Readouts' });
const readoutValues = table => table.locator('tbody tr td:nth-child(2)').allTextContents();

function trackConsole(page) {
  const problems = [];
  page.on('console', (msg) => { if (msg.type() === 'error') problems.push(`console: ${msg.text()}`); });
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  return problems;
}

async function expectNoOverflow(page, { height = false } = {}) {
  const m = await page.evaluate(() => ({
    vw: window.innerWidth,
    vh: window.innerHeight,
    sw: document.scrollingElement.scrollWidth,
    sh: document.scrollingElement.scrollHeight,
  }));
  expect(m.sw, 'horizontal overflow').toBeLessThanOrEqual(m.vw);
  if (height) expect(m.sh, 'vertical overflow').toBeLessThanOrEqual(m.vh);
}

async function expectFocusVisible(page) {
  const f = await page.evaluate(() => {
    const el = document.activeElement;
    const s = getComputedStyle(el);
    return {
      label: el.getAttribute('aria-label') || (el.textContent || '').trim().slice(0, 40) || el.tagName,
      outlineStyle: s.outlineStyle,
      outlineWidth: parseFloat(s.outlineWidth),
      boxShadow: s.boxShadow,
    };
  });
  const outlined = f.outlineStyle !== 'none' && f.outlineWidth > 0;
  const shadowed = f.boxShadow !== 'none';
  expect(outlined || shadowed, `no focus indicator on "${f.label}"`).toBe(true);
}

// Every visible control in the scope must have an accessible name (aria-labelledby, aria-label, <label>, text or title).
async function unnamedControls(scope) {
  return scope.evaluate((root) => {
    const named = [];
    for (const el of root.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary, [role=radio], [role=button]')) {
      if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') continue;
      const byIds = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)
        .map((id) => document.getElementById(id)?.textContent || '').join(' ').trim();
      const labelEl = el.labels && el.labels[0] ? el.labels[0].textContent.trim() : '';
      const name = el.getAttribute('aria-label') || byIds || labelEl || (el.textContent || '').trim() || el.getAttribute('title') || '';
      if (!name) named.push(el.outerHTML.slice(0, 120));
    }
    return named;
  });
}

// The core path, shared by AC1 and AC3. Returns the readout values seen before and after the replay.
async function corePath(page) {
  // Home: the default route with the orbit switcher.
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Lecture orbits' })).toBeVisible();

  // Choose a model: open the Distribution Explorer from its card, then pick the exponential law.
  await page.goto('/#orbit/variables');
  await expect(explorerLink(page)).toBeVisible();
  await explorerLink(page).click();
  await expect(station(page)).toBeVisible();
  const table = readoutsTable(page);
  await expect(table).toBeVisible();
  await station(page).getByRole('radio', { name: 'exponential' }).click();
  await expect(station(page).getByRole('radio', { name: 'exponential' })).toHaveAttribute('aria-checked', 'true');

  // Edit n.
  const size = station(page).getByRole('textbox', { name: /Sample size.*typed value/i });
  await size.fill('512');
  await size.press('Enter');
  await expect(size).toHaveValue('512');
  await expect(page).toHaveURL(/n=512/);

  // Pause, then compare: the readouts must survive a reload of the same URL.
  const stop = page.getByRole('button', { name: 'Stop the experiment', exact: true });
  if (await stop.isVisible()) await stop.click();
  await expect(station(page).getByRole('button', { name: 'Play the experiment', exact: true })).toBeVisible();
  const before = await readoutValues(table);
  await page.reload();
  await expect(table).toBeVisible();
  const stopAgain = page.getByRole('button', { name: 'Stop the experiment', exact: true });
  if (await stopAgain.isVisible()) await stopAgain.click();
  await expect(station(page).getByRole('button', { name: 'Play the experiment', exact: true })).toBeVisible();
  await expect.poll(() => readoutValues(table)).toEqual(before);

  // Reveal the theory.
  const theory = station(page).locator('details').filter({ has: page.getByText('Why this happens', { exact: true }) });
  await theory.locator('summary').click();
  await expect(theory.locator('.katex').first()).toBeVisible();

  // Return: the close button leaves the explorer and the scene is back.
  await station(page).getByRole('button', { name: 'Close Distribution Explorer', exact: true }).click();
  await expect(station(page)).toHaveCount(0);
  await expect(explorerLink(page)).toBeVisible();
  return before;
}

for (const [label, viewport] of [['1440x900', desktop], ['390x844', phone]]) {
  test(`AC1 core path at ${label}: no page overflow, zero console or page errors`, async ({ page }, testInfo) => {
    const problems = trackConsole(page);
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });

    await page.goto('/');
    await expect(page.getByRole('navigation', { name: 'Lecture orbits' })).toBeVisible();
    await expectNoOverflow(page);

    await page.goto('/#orbit/variables');
    await expect(explorerLink(page)).toBeVisible();
    await explorerLink(page).click();
    await expect(readoutsTable(page)).toBeVisible();
    await expectNoOverflow(page, { height: true });

    await corePath(page);
    await page.goto('/#orbit/variables');
    await expect(explorerLink(page)).toBeVisible();
    await expectNoOverflow(page, { height: true });

    expect(problems, `errors during the core path (${testInfo.project.name})`).toEqual([]);
  });
}

test('AC2 keyboard only: focus is visible, controls are named, disclosures expose state, Escape and close return focus', async ({ page }) => {
  const problems = trackConsole(page);
  await page.setViewportSize(desktop);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#orbit/variables');
  await expect(explorerLink(page)).toBeVisible();

  // Reach the explorer card with Tab only.
  let reached = false;
  for (let i = 0; i < 120 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await page.evaluate(() => document.activeElement?.getAttribute('data-station-id') === 'distribution');
  }
  expect(reached, 'Tab reaches the Distribution Explorer card').toBe(true);
  await expectFocusVisible(page);

  // Open it with Enter: the dock takes focus on its title.
  await page.keyboard.press('Enter');
  await expect(station(page)).toBeVisible();
  await expect(station(page).getByRole('heading', { name: 'Distribution Explorer', exact: true })).toBeFocused();
  expect(await unnamedControls(station(page)), 'unnamed controls in the explorer').toEqual([]);

  // Disclosure state: native <details> state must be exposed; aria-expanded is used if present.
  const summaries = station(page).locator('details > summary');
  await expect(summaries.first(), 'the explorer content has loaded').toBeAttached();
  const count = await summaries.count();
  expect(count, 'explorer has disclosures').toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const s = summaries.nth(i);
    const exposed = await s.evaluate((el) => el.getAttribute('aria-expanded') ?? (el.parentElement.tagName === 'DETAILS' ? String(el.parentElement.open) : null));
    expect(exposed, `disclosure "${await s.textContent()}" exposes its state`).not.toBeNull();
  }
  const tools = summaries.filter({ hasText: 'Reproducibility & tools' });
  await tools.focus();
  await expectFocusVisible(page);
  const openBefore = await tools.evaluate((el) => el.parentElement.open);
  await page.keyboard.press('Enter');
  await expect.poll(() => tools.evaluate((el) => el.parentElement.open)).toBe(!openBefore);

  // Tab moves through the dock, and every stop shows a focus indicator.
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab');
    await expectFocusVisible(page);
  }

  // Escape closes the dock and returns focus to the card that opened it.
  await station(page).getByRole('heading', { name: 'Distribution Explorer', exact: true }).focus();
  await page.keyboard.press('Escape');
  await expect(station(page)).toHaveCount(0);
  await expect(explorerLink(page)).toBeFocused();
  await expectFocusVisible(page);

  // The close button is keyboard reachable too, and returns focus to the same card.
  await page.keyboard.press('Enter');
  await expect(station(page)).toBeVisible();
  const close = station(page).getByRole('button', { name: 'Close Distribution Explorer', exact: true });
  await close.focus();
  await expectFocusVisible(page);
  await page.keyboard.press('Enter');
  await expect(station(page)).toHaveCount(0);
  await expect(explorerLink(page)).toBeFocused();

  expect(problems, 'errors during keyboard navigation').toEqual([]);
});

test('AC3 reduced motion and 4x CPU throttling show the same readouts and record time to first readout', async ({ page }) => {
  const problems = trackConsole(page);
  await page.setViewportSize(desktop);
  await page.emulateMedia({ reducedMotion: 'reduce' });

  // Baseline: the same core path at normal CPU speed.
  const baseline = await corePath(page);

  // Slower CPU, same reduced-motion scenario.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  try {
    await page.goto('/#orbit/variables');
    await expect(explorerLink(page)).toBeVisible();
    const started = Date.now();
    await explorerLink(page).click();
    const table = readoutsTable(page);
    await expect(table).toBeVisible({ timeout: 15_000 });
    const firstReadoutMs = Date.now() - started;
    console.log(`AC3 time to first Distribution Explorer readout at 4x CPU throttling, reduced motion: ${firstReadoutMs} ms`);

    const throttled = await corePath(page);
    expect(throttled).toEqual(baseline);
  } finally {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await cdp.detach();
  }

  expect(problems, 'errors under throttling').toEqual([]);
});

test('AC4 captures home and the explorer at 1440x900 and 390x844, and the primary results are visible', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [label, viewport] of [['1440x900', desktop], ['390x844', phone]]) {
    await page.setViewportSize(viewport);

    await page.goto('/');
    await expect(page.getByRole('navigation', { name: 'Lecture orbits' })).toBeVisible();
    await page.screenshot({ path: `${shotDir}before-home-${label}.png`, fullPage: false });

    await page.goto('/#station/distribution?seed=17&law=2&lambda=0.5&n=256');
    await expect(readoutsTable(page)).toBeVisible();
    await expect(readoutsTable(page)).toBeInViewport();
    await page.screenshot({ path: `${shotDir}before-explorer-${label}.png`, fullPage: false });

    await corePath(page);
    await page.goto('/#station/distribution?seed=17&law=2&lambda=0.5&n=256');
    await expect(readoutsTable(page)).toBeVisible();
    await page.screenshot({ path: `${shotDir}after-explorer-${label}.png`, fullPage: false });
  }
});
