// #197: one device quality profile. The decision table, the `?quality=` override and the once-per-session step-down
// are covered by the unit tests imported here; this file adds the wiring that needs no browser: the renderers read
// the DPR cap and frame gap from the profile, CSS drops backdrop-filter at low, and the e2e specs that need Chrome
// (web/tests/e2e/quality-profile.spec.mjs, web/tests/e2e/quality-throttled.spec.mjs) are in place.
import '../../web/tests/unit/quality.test.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../web/${path}`, import.meta.url), 'utf8');

test('#197: PlateCanvas, the figure loop and plot.tsx size their canvases with the profile DPR cap, not their own constants', () => {
  const plate = read('src/app/plate-canvas.tsx');
  assert.match(plate, /from '\.\/quality'/);
  assert.match(plate, /Math\.min\(devicePixelRatio \|\| 1, profile\.dprCap\)/);
  assert.doesNotMatch(plate, /hardwareConcurrency|small \? 1\.25 : 1\.75|small \? 33 : 16/);

  const kit = read('src/app/lectures/figures/kit.tsx');
  assert.match(kit, /from '\.\.\/\.\.\/quality'/);
  assert.match(kit, /Math\.min\(profile\.dprCap, window\.devicePixelRatio \|\| 1\)/);
  assert.match(kit, /now - last < profile\.frameMs/);
  assert.doesNotMatch(kit, /Math\.min\(2, window\.devicePixelRatio/);

  const plot = read('src/app/plot.tsx');
  assert.match(plot, /useQuality\(\)/);
  assert.match(plot, /Math\.min\(window\.devicePixelRatio \|\| 1, dprCap\)/);
  assert.doesNotMatch(plot, /devicePixelRatio \|\| 1, 2\)/);
});

test('#197: at level low no element keeps a backdrop-filter, and the level is set on <html> before the app renders', () => {
  const css = read('src/app/style.css');
  assert.match(css, /html\[data-quality='low'\] \*,\s*html\[data-quality='low'\] \*::before,\s*html\[data-quality='low'\] \*::after \{[^}]*backdrop-filter: none !important;/);
  const app = read('src/app/app.tsx');
  assert.match(app, /export function mountApp[\s\S]*?pageQuality\(\);[\s\S]*?createRoot\(root\)/);
});

test('#197: the throttled high-versus-low comparison on the production build is a listed CPU-throttled e2e test', () => {
  const title = '#197 production build at 6x CPU: low has no worse p90 frame gap and long-task time than high';
  assert.ok(read('playwright.config.ts').includes(`'${title}'`));
  const spec = read('tests/e2e/quality-throttled.spec.mjs');
  assert.ok(spec.includes(`test('${title}'`));
  assert.match(spec, /setCPUThrottlingRate', \{ rate: 6 \}/);
  assert.match(spec, /preview\(/);
});
