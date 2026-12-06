import { expect, test } from '@playwright/test';

// #424: on the Estimation station the n-1 and n histograms and the two reference lines are told apart by colour
// (and the lines also by dash pattern), and each legend swatch matches the series it names.

const DEFAULT_BG = [8, 8, 8];

/** "rgb(r, g, b)" or "rgba(r, g, b, a)" to [r, g, b, a]. */
function parseColour(value) {
  const m = value.match(/rgba?\(([^)]+)\)/);
  if (!m) throw new Error(`not a colour: ${value}`);
  const [r, g, b, a = '1'] = m[1].split(/[ ,/]+/).filter(Boolean);
  return [Number(r), Number(g), Number(b), Number(a)];
}

/** WCAG relative luminance of an sRGB colour. */
function luminance([r, g, b]) {
  const lin = (c) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Contrast ratio of a colour drawn at its alpha over the background. */
function contrastOver(colour, bg = DEFAULT_BG) {
  const [r, g, b, a] = parseColour(colour);
  const blended = [r, g, b].map((c, i) => a * c + (1 - a) * bg[i]);
  const l1 = luminance(blended), l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function distance(a, b) {
  const pa = parseColour(a), pb = parseColour(b);
  return Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
}

for (const [lang, legendName] of [['en', /n\s*[-−]\s*1/], ['ru', /n\s*[-−]\s*1/]]) {
  test(`estimation: histograms and reference lines are distinct and the legend matches (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((l) => localStorage.setItem('statum-lab:lang', l), lang);
    await page.goto('/#station/estimation');
    const dock = page.getByTestId('station-dock');
    await expect(dock).toBeVisible();
    const chart = dock.locator('figure.chart').first();
    await expect(chart.locator('.chart-series--hist')).toHaveCount(2);

    const colours = await chart.evaluate((fig) => {
      const cs = (el) => getComputedStyle(el);
      const hists = [...fig.querySelectorAll('.chart-series--hist')];
      const rules = [...fig.querySelectorAll('.chart-series--rule')];
      const keys = [...fig.querySelectorAll('figcaption .chart-key')];
      const histKeys = keys.filter((k) => k.classList.contains('chart-key--hist'));
      const ruleKeys = keys.filter((k) => k.classList.contains('chart-key--rule'));
      const bg = (() => {
        let el = fig;
        while (el) {
          const c = getComputedStyle(el).backgroundColor;
          if (c && !/rgba\(.*,\s*0\)$/.test(c) && c !== 'transparent') return c;
          el = el.parentElement;
        }
        return 'rgb(8, 8, 8)';
      })();
      const line = (g) => g.querySelector('line');
      return {
        bg,
        histFills: hists.map((g) => cs(g.querySelector('rect')).fill),
        histKeyBg: histKeys.map((k) => cs(k.querySelector('i')).backgroundColor),
        histLabels: histKeys.map((k) => k.textContent),
        ruleStrokes: rules.map((g) => cs(line(g)).stroke),
        ruleDashes: rules.map((g) => cs(line(g)).strokeDasharray),
        ruleKeyColour: ruleKeys.map((k) => cs(k.querySelector('i')).borderTopColor),
        ruleKeyStyle: ruleKeys.map((k) => cs(k.querySelector('i')).borderTopStyle),
        ruleLabels: ruleKeys.map((k) => k.textContent),
      };
    });

    // two histograms, two reference lines, legend entries for each
    expect(colours.histFills).toHaveLength(2);
    expect(colours.ruleStrokes).toHaveLength(2);
    expect(colours.histKeyBg).toHaveLength(2);
    expect(colours.ruleKeyColour).toHaveLength(2);

    // the n-1 histogram (first) and the n histogram (second) have visibly different fills
    expect(colours.histFills[0]).not.toBe(colours.histFills[1]);
    expect(distance(colours.histFills[0], colours.histFills[1])).toBeGreaterThan(60);

    // each legend swatch matches the fill of the histogram it names, in order
    expect(colours.histKeyBg[0]).toBe(colours.histFills[0]);
    expect(colours.histKeyBg[1]).toBe(colours.histFills[1]);
    // the legend text names each histogram: n - 1 for the first, plain n for the second
    expect(colours.histLabels[0]).toMatch(legendName);
    expect(colours.histLabels[1]).toMatch(/n/);
    expect(colours.histLabels[1]).not.toMatch(legendName);

    // the true sigma^2 line (first rule, solid) and the mean-of-s^2-with-n line (second rule, dashed)
    expect(colours.ruleStrokes[0]).not.toBe(colours.ruleStrokes[1]);
    expect(colours.ruleDashes[0]).toBe('none');
    expect(colours.ruleDashes[1]).not.toBe('none');
    expect(colours.ruleKeyStyle[0]).toBe('solid');
    expect(colours.ruleKeyStyle[1]).toBe('dashed');
    expect(colours.ruleKeyColour[0]).toBe(colours.ruleStrokes[0]);
    expect(colours.ruleKeyColour[1]).toBe(colours.ruleStrokes[1]);

    // graphics against the chart background: at least the 3:1 floor for non-text marks
    for (const c of [...colours.histFills, colours.ruleStrokes[0], colours.ruleStrokes[1]]) {
      expect(contrastOver(c, parseColour(colours.bg).slice(0, 3))).toBeGreaterThanOrEqual(3);
    }
  });
}
