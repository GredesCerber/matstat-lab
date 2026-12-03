import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// The human authorized this acceptance path in the Codex session on 2026-12-03.

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const ids = ['theory', 'empirical', 'approximation', 'miss'];
const declarations = source => Object.fromEntries([...source.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, key, value]) => [key, value.trim()]));
const luminance = hex => {
  const rgb = hex.slice(1).match(/../g).map(x => parseInt(x, 16) / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
  return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
};
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + .05) / (Math.min(luminance(a), luminance(b)) + .05);

test('every scientific role has a named colour, line style and Russian/English text label', () => {
  const css = read('../../web/src/styles/chart-tokens.css');
  const labels = JSON.parse(read('../../web/src/styles/chart-labels.json'));
  const vars = declarations(css.split('[data-chart-theme="light"]')[0]);
  for (const id of ids) {
    assert.match(vars[`--chart-${id}-color`], /^#[\da-f]{6}$/i, id);
    assert.ok(vars[`--chart-${id}-dash`], `${id}: line style`);
    for (const lang of ['ru', 'en']) assert.ok(labels[id][lang]?.trim(), `${id}: ${lang} label`);
    assert.ok(css.includes(`[data-chart-token="${id}"]`), `${id}: consumer selector`);
  }
  assert.equal(vars['--chart-empirical-dash'], 'none');
  assert.notEqual(vars['--chart-theory-dash'], 'none');
  assert.equal(new Set(ids.map(id => vars[`--chart-${id}-dash`])).size, 4, 'roles remain distinguishable in monochrome');
});

test('all labels and meaningful strokes meet contrast thresholds on both chart surfaces in each theme', () => {
  const css = read('../../web/src/styles/chart-tokens.css');
  const [dark, light] = css.split('[data-chart-theme="light"]');
  for (const [theme, source] of [['dark', dark], ['light', light.split('}')[0]]]) {
    const vars = declarations(source);
    for (const id of ids) for (const surface of ['background', 'surface']) {
      const ratio = contrast(vars[`--chart-${id}-color`], vars[`--chart-${surface}`]);
      assert.ok(ratio >= 4.5, `${theme}/${id}/${surface}: text contrast ${ratio} < 4.5`);
      assert.ok(ratio >= 3, `${theme}/${id}/${surface}: line contrast ${ratio} < 3`);
    }
  }
  assert.doesNotMatch(css, /(?:^|[;{])\s*(?:opacity|stroke-opacity|fill-opacity)\s*:/, 'alpha must not silently reduce the measured contrast');
});

test('the review sheet shows all roles on light and dark charts with real text and retains the visual direction', () => {
  const html = read('../../design/chart-tokens.html');
  const note = read('../../design/chart-tokens.md');
  assert.match(note, /visual direction is unchanged/i);
  assert.match(html, /chart-tokens\.css/);
  for (const theme of ['dark', 'light']) {
    const panel = html.split(`data-chart-theme="${theme}"`)[1]?.split('</section>')[0];
    assert.ok(panel, `${theme}: sample chart`);
    assert.match(panel, /<svg/);
    assert.match(panel, /<title/);
    for (const id of ids) assert.ok(panel.includes(`data-chart-token="${id}"`), `${theme}/${id}: sample mark`);
  }
  for (const label of ['Теория', 'Эксперимент', 'Приближение', 'Непопадание']) assert.ok(html.includes(label), `${label}: real visible text`);
});
