import { expect, test } from '@playwright/test';

// #348: a first-time student understands every word on the home scene. Internal jargon and code-like decorative
// labels are gone (in the DOM and on the globe canvas), the active-sample bar says what the sample is and who uses it,
// and every figure in the sample record says what it shows about the current sample.

const orbits = ['probability', 'variables', 'limits', 'statistics'];
// Text that must not be visible anywhere on the home, in either language.
const bannedText = [
  'ЯДРО ДАННЫХ', 'DATA CORE', 'Ядро с зерном', 'Seeded kernel', '·· / ···', 'задан зерном', 'Every run is seeded',
  'Ядро · #', 'Kernel · #',
];
// Code-like tags the globe used to paint: satellite call signs and city codes.
const bannedCanvas = ['PROBE', 'ARRAY', 'RELAY', 'LON', 'NYC', 'SAO', 'NBO', 'SIN', 'TYO'];

/** Records every string a 2D canvas draws, so labels painted on the globe can be checked like DOM text. */
async function recordCanvasText(page) {
  await page.addInitScript(() => {
    const drawn = new Set();
    Object.defineProperty(window, '__drawnText', { value: drawn });
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      drawn.add(String(text));
      return fill.call(this, text, ...rest);
    };
  });
}

async function setLanguage(page, lang) {
  await page.addInitScript((value) => localStorage.setItem('statum-lab:lang', value), lang);
}

const sizes = [
  { name: 'laptop', use: { viewport: { width: 1366, height: 768 } } },
  { name: 'phone', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
];

for (const size of sizes) {
  test.describe(`home at ${size.name} size`, () => {
    test.use(size.use);
    for (const lang of ['ru', 'en']) {
      test(`(${lang}) shows no internal jargon on any orbit, in the page or on the globe`, async ({ page }) => {
        await recordCanvasText(page);
        await setLanguage(page, lang);
        for (const orbit of orbits) {
          await page.goto(`/#orbit/${orbit}`);
          await expect(page.locator('.orbit-console')).toBeVisible();
          const text = await page.locator('body').innerText();
          for (const banned of bannedText) expect(text, `${orbit}: "${banned}"`).not.toContain(banned);
        }
        // Give the globe time to paint several frames, satellites included.
        await page.waitForTimeout(1500);
        const drawn = await page.evaluate(() => [...window.__drawnText]);
        for (const banned of bannedCanvas) expect(drawn, `canvas: "${banned}"`).not.toContain(banned);
      });
    }
  });
}

test('the globe badge names the Earth in plain words', async ({ page }) => {
  await page.goto('/#orbit/variables');
  await expect(page.locator('.orbital-legend')).toHaveText(/Earth\s*·\s*experiments in orbit/i);
});

test('the active-sample bar says what the sample is and which stations use it, and explains the seed', async ({ page }) => {
  await page.goto('/#orbit/variables');
  const note = page.locator('.orbit-console-note');
  await expect(note).toBeVisible();
  // The one visible station that reads the shared sample, and the sample record drawer.
  await expect(note).toContainText('Convergence');
  await expect(note).toContainText('Sample record');
  // The longer story sits in the note's description, reachable by keyboard and screen readers, not only on hover.
  await expect(note).toHaveAccessibleDescription(/Use Active Sample/);
  await note.focus();
  await expect(note).toBeFocused();
  // The bar keeps the numbers it names: n and the seed.
  const seed = page.locator('.orbit-console .session-source');
  await expect(seed).toContainText('2048');
  await expect(seed).toHaveAccessibleDescription(/same seed gives the same sample/i);
  await expect(seed).toHaveAttribute('title', /same seed gives the same sample/i);
  // Russian has its own wording.
  await page.locator('.lab-lang').click();
  await expect(note).toContainText('Сходимость');
  await expect(note).toContainText('Журнал выборки');
  await expect(seed).toHaveAccessibleDescription(/то же зерно даёт ту же выборку/i);
});

for (const lang of ['ru', 'en']) {
  test(`(${lang}) every figure in the sample record says what it shows about the current sample`, async ({ page }) => {
    await setLanguage(page, lang);
    await page.goto('/#record');
    const drawer = page.getByTestId('drawer-record');
    await expect(drawer).toBeVisible();
    // One line ties the drawer to the bar on the scene.
    await expect(drawer.locator('.record-intro')).toContainText('2048');
    const figures = drawer.locator('.record-figure');
    await expect(figures).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      const caption = figures.nth(i).locator('.record-caption');
      await expect(caption).toBeVisible();
      expect((await caption.innerText()).trim().length).toBeGreaterThan(20);
    }
    // The trefoil caption explains its highlighted band: F(x) of the selected value of the sample.
    await expect(figures.nth(2).locator('.record-caption')).toContainText('F(x)');
  });
}
