import { expect, test } from '@playwright/test';
import { stations, orbits } from '../src/stations/catalog.ts';

const sizes = [[1366, 768], [1920, 1080], [3840, 2160]];
const routes = [...orbits.map(o => `#orbit/${o.id}`), ...stations.map(s => `#station/${s.id}?seed=95`)];

async function open(page, route, frozen = false) {
  await page.goto('/' + route);
  await expect(page.locator('.orbital-field')).toBeVisible();
  if (frozen) await page.clock.runFor(2000);
  await expect(page.locator('.orbital-lab')).toHaveAttribute('data-intro', 'false');
  if (route.startsWith('#station/')) {
    const dock = page.getByTestId('station-dock');
    await expect(dock).toBeVisible();
    await expect(dock.locator('.station-status[role="status"]')).toHaveCount(0);
    await expect(dock.locator('[role="alert"]')).toHaveCount(0);
    // Every ready station must finish its first draw before layout is assessed.
    await expect(dock.locator('.readouts, .method-value, .station-pending').first()).toBeVisible();
  }
  await page.evaluate(() => document.fonts.ready);
}

async function layout(page) {
  return page.evaluate(() => {
    const scene = document.querySelector('.orbital-field');
    const rect = scene.getBoundingClientRect();
    const framed = [];
    for (let el = scene; el; el = el.parentElement) {
      const s = getComputedStyle(el);
      if (['Top', 'Right', 'Bottom', 'Left'].some(side => parseFloat(s[`border${side}Width`]) > 0))
        framed.push(el.className || el.tagName);
    }
    const clipped = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const text = walk.currentNode;
      const parent = text.parentElement;
      if (!text.textContent.trim() || !parent) continue;
      const htmlText = parent.namespaceURI === 'http://www.w3.org/1999/xhtml';
      const svgText = parent.namespaceURI === 'http://www.w3.org/2000/svg' && ['text', 'tspan'].includes(parent.localName);
      if (!htmlText && !svgText) continue;
      if (parent.closest('script,style,.katex-mathml,.sr-only,.orbit-sr,[hidden],[inert]')) continue;
      if (parent.closest('.skip:not(:focus-within)')) continue;
      const style = getComputedStyle(parent);
      if (style.visibility !== 'visible' || style.display === 'none' || style.opacity === '0') continue;
      const range = document.createRange(); range.selectNodeContents(text);
      const glyphs = [...range.getClientRects()].filter(r => r.width && r.height);
      if (!glyphs.length) continue;
      let scrollX = false, scrollY = false;
      for (let el = parent; el && el !== document.body; el = el.parentElement) {
        const css = getComputedStyle(el);
        scrollX ||= /^(auto|scroll)$/.test(css.overflowX);
        scrollY ||= /^(auto|scroll)$/.test(css.overflowY);
        // Internal scrollports intentionally expose their content by scrolling;
        // hidden/clip boxes and line-clamped text have no such recovery path.
        const x = !scrollX && /^(hidden|clip)$/.test(css.overflowX);
        const y = !scrollY && /^(hidden|clip)$/.test(css.overflowY);
        if (!x && !y) continue;
        const box = el.getBoundingClientRect();
        if (!box.width || !box.height) break;
        if (glyphs.some(r => (x && (r.left < box.left - 1 || r.right > box.right + 1)) || (y && (r.top < box.top - 1 || r.bottom > box.bottom + 1)))) {
          clipped.push({ text: text.textContent.trim().slice(0, 140), box: el.getAttribute('class') || el.tagName });
          break;
        }
      }
    }
    return {
      viewport: { width: innerWidth, height: innerHeight },
      document: { width: document.scrollingElement.scrollWidth, height: document.scrollingElement.scrollHeight },
      scene: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }, framed, clipped,
    };
  });
}

test('clipping detector distinguishes lost text from a recoverable internal scrollport', async ({ page }) => {
  await page.setContent(`<style>
    body { margin:0 } .orbital-field { position:fixed; inset:0; pointer-events:none }
    .clipped { overflow:hidden; white-space:nowrap; width:40px; height:20px }
    .scroll { overflow:auto; width:120px; height:20px } .long { height:200px }
    svg { overflow:hidden }
  </style><div class="orbital-field"></div>
  <div class="clipped">THIS TEXT IS LOST</div>
  <div class="scroll"><div class="long">RECOVERABLE TEXT</div></div>
  <svg width="40" height="20"><text y="14">SVG TEXT IS LOST</text></svg>`);
  const result = await layout(page);
  expect(result.clipped.some(c => c.text === 'THIS TEXT IS LOST')).toBe(true);
  expect(result.clipped.some(c => c.text === 'SVG TEXT IS LOST')).toBe(true);
  expect(result.clipped.some(c => c.text === 'RECOVERABLE TEXT')).toBe(false);
});

for (const [width, height] of sizes) {
  test(`fullscreen geometry and unclipped text on every orbit/station at ${width}x${height}`, async ({ page }, info) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const results = [];
    for (const route of routes) {
      await open(page, route);
      const result = await layout(page);
      results.push({ route, ...result });
      expect.soft(result.document, `${route}: document scrollbars`).toEqual({ width, height });
      expect.soft(result.scene, `${route}: scene must fill the viewport`).toEqual({ x: 0, y: 0, width, height });
      expect.soft(result.framed, `${route}: framing border around scene`).toEqual([]);
      expect.soft(result.clipped, `${route}: text clipped by a bounding box`).toEqual([]);
    }
    await info.attach('fullscreen-layout', { body: JSON.stringify(results, null, 2), contentType: 'application/json' });
  });

  test(`reviewable screenshot baselines at ${width}x${height}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // Satellite text metrics are cached on first draw. Load the real bundled
    // font before mounting, so a cold cache cannot record fallback metrics.
    await page.route('**/', async route => {
      if (route.request().resourceType() !== 'document') return route.continue();
      const response = await route.fetch();
      const html = (await response.text()).replace('<script type="module" src="/src/main.tsx"></script>', `
        <script type="module">
          import '/node_modules/@fontsource/ibm-plex-mono/500.css';
          import '/node_modules/@fontsource/ibm-plex-mono/400.css';
          const fonts = await Promise.all([
            document.fonts.load('500 9.5px "IBM Plex Mono"'),
            document.fonts.load('400 9px "IBM Plex Mono"'),
          ]);
          if (fonts.some(faces => faces.length === 0)) throw new Error('Canvas fixture fonts unavailable');
          await import('/src/main.tsx');
        </script>`);
      await route.fulfill({ response, body: html });
    });
    await page.clock.install({ time: new Date('2026-11-30T00:00:00Z') });
    await page.clock.pauseAt(new Date('2026-11-30T00:00:01Z'));
    for (const route of [...orbits.map(o => `#orbit/${o.id}`), '#station/distribution?seed=95', '#station/sample?seed=95', '#station/scatter?seed=95']) {
      await open(page, route, true);
      const name = route.split('?')[0].slice(1).replace('/', '-');
      // Negative control can only turn this gate RED. It never updates a golden
      // or suppresses an assertion; use it to demonstrate a real diff artifact.
      if (process.env.STATUM_VISUAL_MUTATION === '1')
        await page.addStyleTag({ content: '.orbit-heading h1 { color: #ff0000 !important }' });
      await expect(page).toHaveScreenshot(`fullscreen-${width}x${height}-${name}.png`, {
        animations: 'disabled', caret: 'hide', scale: 'css', threshold: 0.15, maxDiffPixels: 0,
      });
    }
  });

  test(`Earth camera advances without input over three seconds at ${width}x${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(() => {
      // In the current 2D Earth renderer the first cos after clearing its canvas
      // is cos(camera). Observe that real camera, not unrelated star animation.
      const clear = CanvasRenderingContext2D.prototype.clearRect;
      const cos = Math.cos;
      let cameraNext = false;
      window.earthCameraSamples = [];
      CanvasRenderingContext2D.prototype.clearRect = function (...args) {
        if (this.canvas.closest('.orbital-disc')) cameraNext = true;
        return clear.apply(this, args);
      };
      Math.cos = function (value) {
        if (cameraNext) {
          cameraNext = false;
          window.earthCameraSamples.push({ angle: value, at: performance.now() });
        }
        return cos(value);
      };
    });
    await open(page, '#orbit/probability');
    await expect.poll(() => page.evaluate(() => window.earthCameraSamples.length)).toBeGreaterThan(2);
    const first = await page.evaluate(() => window.earthCameraSamples.at(-1));
    await page.waitForTimeout(3000);
    const last = await page.evaluate(() => window.earthCameraSamples.at(-1));
    await info.attach('earth-camera', { body: JSON.stringify({ first, last }), contentType: 'application/json' });
    expect(last.at - first.at, 'Earth must keep rendering for the observation interval').toBeGreaterThan(2500);
    expect(last.angle - first.angle, 'Earth camera angle must advance without input').toBeGreaterThan(0.01);
  });
}
