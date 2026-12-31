import { expect, test } from '@playwright/test';

// A student on a phone and a teacher at a projector must be able to read a chart, reach the parameters and read a lecture.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

const phone = { width: 390, height: 664 }; // a phone with the bars of its browser

/** The least size on screen of the axis numbers of the station's charts. */
const leastTick = (page) => page.getByTestId('station-dock').locator('figure.chart > svg').evaluateAll((charts) =>
  Math.min(...(charts.length ? charts : [null]).flatMap((svg) => {
    if (!svg) return [0]; // nothing measured is not a pass
    const box = svg.getBoundingClientRect(), view = svg.viewBox.baseVal;
    const scale = Math.min(box.width / view.width, box.height / view.height);
    return [...svg.querySelectorAll('.chart-axis > text')].map((el) => Number.parseFloat(getComputedStyle(el).fontSize) * scale);
  })));

for (const [width, height] of [[1280, 720], [1366, 650]]) {
  test(`the axis numbers keep their size on a short ${width}x${height} screen`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const id of ['confidence', 'distribution']) {
      await page.goto(`/#station/${id}`);
      await expect(page.getByTestId('station-dock').getByRole('table', { name: 'Readouts' })).toBeVisible();
      await expect.poll(() => leastTick(page), id).toBeGreaterThanOrEqual(10.5);
    }
  });
}

test('the chart draws higher again when the window grows', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/#station/confidence');
  const height = () => page.getByTestId('station-dock').locator('figure.chart > svg').first().evaluate((svg) => svg.viewBox.baseVal.height);
  await expect.poll(height).toBeLessThan(200);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect.poll(height).toBe(260);
});

test('a long formula of a worked example stays inside its column on a projector', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const step of ['6/2', '8/6', '12/3']) {
    await page.goto(`/#lecture/${step}`);
    const example = page.locator(`.story-step[data-step="${step.split('/')[1]}"] .lecture-example`);
    await expect(example.locator('.tex-long').first()).toBeAttached();
    expect(await example.evaluate((box) => box.scrollWidth - box.clientWidth), step).toBeLessThanOrEqual(0);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: phone, hasTouch: true });

  test('one tap from the chart leads to the parameters, and they come before the theory', async ({ page }) => {
    await page.goto('/#station/confidence');
    const dock = page.getByTestId('station-dock');
    await expect(dock.getByRole('table', { name: 'Readouts' })).toBeVisible();
    const button = dock.getByRole('button', { name: 'Parameters', exact: true });
    await expect(button).toBeInViewport({ ratio: 1 });
    await button.click();
    await expect(dock.getByRole('slider').first()).toBeInViewport();
    // The panel has the focus, not a field in it: a field would open the keyboard of the phone over the sliders.
    expect(await page.evaluate(() => document.activeElement?.matches('.parameters'))).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.parameters')))).toBe(true);
    // The order of the page is the order of the keyboard: numbers, model, theory.
    const order = await dock.evaluate((el) => {
      const all = [...el.querySelectorAll('.readouts, .parameters, .live-formula')];
      return all.map((node) => node.classList[0] === 'panel' ? 'parameters' : node.classList[0]);
    });
    expect(order.slice(0, 2)).toEqual(['readouts', 'parameters']);
  });

  test('a rejected law does not take its own field away', async ({ page }) => {
    await page.goto('/#station/lln?seed=4&law=5&N=2000');
    const dock = page.getByTestId('station-dock');
    const field = dock.locator('.parameters').getByRole('textbox', { name: /^Your law/ });
    await field.fill('0 1 2 | 0.2 0.5 0.2');
    await field.press('Enter');
    await expect(dock.getByRole('alert')).toContainText('not 1');
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('0 1 2 | 0.2 0.5 0.2');
    await expect(dock.getByRole('slider').first()).toBeAttached();
  });

  test('a turned phone keeps a half-typed law, the open folds and the focus', async ({ page }) => {
    await page.goto('/#station/lln?seed=4&law=5&N=2000');
    const panel = page.getByTestId('station-dock').getByRole('region', { name: 'Station parameters' });
    const field = panel.getByRole('textbox', { name: /^Your law/ });
    await field.scrollIntoViewIfNeeded();
    await panel.locator('details').first().evaluate((fold) => { fold.open = true; });
    await field.fill('0 1 2 | 0.2 0.5');
    for (const size of [{ width: 844, height: 390 }, phone]) {
      await page.setViewportSize(size);
      await expect.poll(() => panel.evaluate((el) => Boolean(el.closest('.outputs')))).toBe(size.width < 760);
      await expect(field).toBeFocused();
      await expect(field).toHaveValue('0 1 2 | 0.2 0.5');
      await expect(panel.locator('details').first()).toHaveAttribute('open', '');
    }
  });

  test('a turned phone keeps a half-typed number', async ({ page }) => {
    await page.goto('/#station/confidence?seed=3&n=10');
    const field = page.getByTestId('station-dock').getByRole('textbox', { name: /^Sample size n/ });
    await field.fill('25');
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(() => field.evaluate((el) => Boolean(el.closest('.outputs')))).toBe(false);
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('25');
    await field.press('Enter');
    await expect(page).toHaveURL(/n=25/);
  });

  test('the table of the convergence lab keeps a row on one line', async ({ page }) => {
    await page.goto('/#station/convergence-lab');
    const row = page.getByTestId('station-dock').getByRole('table', { name: 'Readouts' }).getByRole('row').nth(1);
    await expect(row).toBeVisible();
    const cells = await row.locator('td').evaluateAll((list) => list.map((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const box = range.getBoundingClientRect();
      return { middle: box.top + box.height / 2, height: box.height };
    }));
    const [observed, theory] = cells.slice(-2);
    expect(Math.abs(observed.middle - theory.middle)).toBeLessThan(6);
    expect(theory.height).toBeLessThan(30);
  });

  test('a quantity has the width of the line, and the table keeps its roles', async ({ page }) => {
    await page.goto('/#station/confidence');
    const table = page.getByTestId('station-dock').getByRole('table', { name: 'Readouts' });
    const name = table.getByRole('rowheader').first();
    await expect(name).toBeVisible();
    expect((await name.boundingBox()).width).toBeGreaterThan(250);
    await expect(table.getByRole('row').nth(1).getByRole('cell')).toHaveCount(3);
    await expect(table.getByRole('columnheader', { name: 'Theory' })).toBeVisible();
  });

  test('the text of a lecture is not read through a slit', async ({ page }) => {
    for (const step of ['7/2', '12/4']) {
      await page.goto(`/#lecture/${step}`);
      const text = page.getByTestId('story-text');
      await expect(text).toBeVisible();
      expect((await text.boundingBox()).height, step).toBeGreaterThanOrEqual(290);
      // At the end of the page the whole column and the step buttons are on the screen together.
      await page.locator('.scene-dock-body').evaluate((el) => { el.scrollTop = el.scrollHeight; });
      await expect(text).toBeInViewport({ ratio: 0.98 });
      await expect(page.locator('.story-foot')).toBeInViewport({ ratio: 0.98 });
    }
  });

  test('a tall phone shows the figure, the text and the step buttons together', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#lecture/12/4');
    await expect(page.getByTestId('story-text')).toBeVisible();
    await page.locator('.scene-dock-body').evaluate((el) => { el.scrollTop = el.scrollHeight; });
    for (let step = 0; step < 2; step++) {
      for (const part of ['.story-figure .figure', '[data-testid="story-text"]', '.story-foot']) {
        await expect(page.locator(part)).toBeInViewport({ ratio: 0.95 });
      }
      const top = await page.locator('.story-figure .figure').evaluate((el) =>
        el.getBoundingClientRect().top - document.querySelector('.scene-dock-body').getBoundingClientRect().top);
      expect(top).toBeGreaterThan(-40);
      await page.locator('.story-foot').getByRole('button', { name: /next/i }).click();
    }
  });

  test('the numbers beside a lecture figure are whole and clear of its captions', async ({ page }) => {
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: phone.height });
      for (const [step, beside] of [['6/3', '.centre-table'], ['11/5', '.ci-gauge'], ['12/4', '.court-gauge']]) {
        await page.goto(`/#lecture/${step}`);
        await expect(page.locator(`.figure ${beside}`)).toBeVisible();
        const found = await page.locator('.figure').evaluate((figure, selector) => {
          const right = figure.getBoundingClientRect().right;
          const box = figure.querySelector(selector);
          const parts = [box, ...box.querySelectorAll('*')].filter((el) => !el.closest('.katex-mathml') && el.getClientRects().length);
          const edge = Math.max(...parts.map((el) => el.getBoundingClientRect().right));
          const a = box.getBoundingClientRect();
          const hits = [...figure.querySelectorAll('.figure-label')].filter((label) => {
            const b = label.getBoundingClientRect();
            return a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
          }).map((label) => label.textContent.slice(0, 40));
          return { cut: Math.max(0, Math.round(edge - right)), hits };
        }, beside);
        expect(found, `${width}px, ${step}`).toEqual({ cut: 0, hits: [] });
      }
    }
  });
});
