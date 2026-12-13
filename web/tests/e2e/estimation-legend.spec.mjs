import { expect, test } from '@playwright/test';

// #424: on the Estimation station the n-1 and n histograms and the two reference lines are told apart by colour
// (and the lines also by dash pattern), and each legend swatch matches the series it names.

/** "rgb(r, g, b)" or "rgba(r, g, b, a)" to [r, g, b, a]. */
function parseColour(value) {
  const m = value.match(/rgba?\(([^)]+)\)/);
  if (!m) throw new Error(`not a colour: ${value}`);
  const [r, g, b, a = '1'] = m[1].split(/[ ,/]+/).filter(Boolean);
  return [Number(r), Number(g), Number(b), Number(a)];
}

function distance(a, b) {
  const pa = parseColour(a), pb = parseColour(b);
  return Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
}

function assertRenderedContrast(result) {
  if (result.samples === 0) throw new Error('no solid glyph pixels were detected');
  if (result.minimumRatio < 3) {
    throw new Error(`rendered graphics contrast ${result.minimumRatio.toFixed(2)}:1 is below 3:1`);
  }
}

async function decodeAndMeasure(page, baselinePng, markedPng, points) {
  return page.evaluate(async ({ baselineBytes, markedBytes, samplePoints }) => {
    async function pixels(bytes) {
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(bitmap, 0, 0);
      const data = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
      bitmap.close();
      return { width: canvas.width, height: canvas.height, data };
    }
    const [background, marked] = await Promise.all([pixels(baselineBytes), pixels(markedBytes)]);
    if (background.width !== marked.width || background.height !== marked.height) {
      throw new Error('contrast screenshots have different dimensions');
    }
    const luminance = ([r, g, b]) => {
      const linear = (channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    };
    const ratios = [];
    let weakest = null;
    for (const { x, y } of samplePoints) {
      const scaleX = background.width / innerWidth, scaleY = background.height / innerHeight;
      const centerX = Math.floor(x * scaleX), centerY = Math.floor(y * scaleY);
      let strongest = null;
      // Probe a tiny neighborhood to land on the stroke core despite subpixel SVG alignment.
      // Geometry selects actual mark locations; never discard a sample just because it is low contrast.
      for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) {
        const px = centerX + dx, py = centerY + dy;
        if (px < 0 || py < 0 || px >= background.width || py >= background.height) continue;
        const offset = (py * background.width + px) * 4;
        const bg = [background.data[offset], background.data[offset + 1], background.data[offset + 2]];
        const fg = [marked.data[offset], marked.data[offset + 1], marked.data[offset + 2]];
        const delta = fg.reduce((sum, channel, i) => sum + (channel - bg[i]) ** 2, 0);
        if (!strongest || delta > strongest.delta) strongest = { bg, fg, delta };
      }
      if (!strongest) continue;
      const l1 = luminance(strongest.fg), l2 = luminance(strongest.bg);
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      ratios.push(ratio);
      if (!weakest || ratio < weakest.ratio) weakest = { ratio, point: { x, y }, bg: strongest.bg, fg: strongest.fg };
    }
    return { samples: ratios.length, minimumRatio: ratios.length ? Math.min(...ratios) : null, weakest };
  }, {
    baselineBytes: Array.from(baselinePng),
    markedBytes: Array.from(markedPng),
    samplePoints: points,
  });
}

async function collectMarkPoints(chart) {
  return chart.evaluate((figure) => {
    const groups = [...figure.querySelectorAll('.chart-series')];
    const svg = figure.querySelector('svg');
    const clip = figure.querySelector('clipPath rect');
    const matrix = svg.getScreenCTM();
    const screenPoint = (x, y) => {
      const point = svg.createSVGPoint();
      point.x = x;
      point.y = y;
      return point.matrixTransform(matrix);
    };
    const clipLeft = screenPoint(Number(clip.getAttribute('x')), 0).x;
    const clipRight = screenPoint(Number(clip.getAttribute('x')) + Number(clip.getAttribute('width')), 0).x;
    const clipTop = screenPoint(0, Number(clip.getAttribute('y'))).y;
    const clipBottom = screenPoint(0, Number(clip.getAttribute('y')) + Number(clip.getAttribute('height'))).y;
    const pointsByGroup = groups.map((group) => {
      // #559: the replicate model adds two dots (one per divisor) above the histograms; probe their centres too.
      const shapes = [...group.querySelectorAll('rect, line, circle')];
      const isRule = group.classList.contains('chart-series--rule');
      const points = [];
      for (const shape of shapes) {
        const box = shape.getBoundingClientRect();
        if (isRule) {
          // Chart reference rules are vertical. Probe solid-line cores or the midpoint of every on-dash.
          const svg = group.closest('svg');
          const svgMatrix = svg.getScreenCTM();
          const scale = svgMatrix.d;
          const svgTop = screenPoint(0, 0).y;
          const y1 = Number(shape.getAttribute('y1'));
          const y2 = Number(shape.getAttribute('y2'));
          const style = getComputedStyle(shape);
          const dash = style.strokeDasharray === 'none' ? [] : style.strokeDasharray.match(/[\d.]+/g)?.map(Number) ?? [];
          const on = dash.length ? dash[0] : 12 / scale;
          const period = dash.length > 1 ? dash[0] + dash[1] : on;
          for (let y = y1 + on / 2; y < y2; y += period) {
            points.push({ x: box.left + box.width / 2, y: svgTop + y * scale });
          }
        } else if (shape.tagName === 'circle') {
          points.push({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
        } else if (box.width >= 3 && box.height >= 6) {
          // The centers of histogram rectangles avoid antialiased edges.
          const x = box.left + box.width / 2, y = box.top + box.height / 2;
          if (x > clipLeft + 4 && x < clipRight - 24 && y > clipTop + 4 && y < clipBottom - 2) {
            points.push({ x, y });
          }
        }
      }
      return points;
    });
    return pointsByGroup;
  });
}

async function hideSeriesForBaseline(chart) {
  await chart.evaluate((figure) => {
    figure.querySelectorAll('.chart-series').forEach((series) => {
      series.dataset.contrastProbeOriginalVisibility = series.style.visibility;
      series.dataset.contrastProbeOriginalOpacity = series.style.opacity;
      series.style.visibility = 'hidden';
    });
  });
}

async function showOnlySeries(chart, index, opacity = '') {
  await chart.evaluate((figure, { targetIndex, targetOpacity }) => {
    const series = [...figure.querySelectorAll('.chart-series')];
    series.forEach((node) => {
      node.style.visibility = 'hidden';
    });
    series[targetIndex].style.visibility = 'visible';
    if (targetOpacity !== '') series[targetIndex].style.opacity = targetOpacity;
  }, { targetIndex: index, targetOpacity: opacity });
}

async function restoreSeries(chart) {
  await chart.evaluate((figure) => {
    figure.querySelectorAll('.chart-series').forEach((series) => {
      series.style.visibility = series.dataset.contrastProbeOriginalVisibility;
      series.style.opacity = series.dataset.contrastProbeOriginalOpacity;
      delete series.dataset.contrastProbeOriginalVisibility;
      delete series.dataset.contrastProbeOriginalOpacity;
    });
  });
}

async function renderedContrast(page, chart, baselinePng, index, points, opacity = '') {
  await showOnlySeries(chart, index, opacity);
  const marked = await page.screenshot({ animations: 'disabled' });
  return decodeAndMeasure(page, baselinePng, marked, points[index]);
}

for (const [lang, legendName] of [['en', /n\s*[-−]\s*1/], ['ru', /n\s*[-−]\s*1/]]) {
  test(`estimation: histograms and reference lines are distinct and the legend matches (${lang})`, async ({ page }) => {
    // Render/decode six screenshot states per locale; allow the same proof under full-suite worker contention.
    test.setTimeout(90_000);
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
      const line = (g) => g.querySelector('line');
      return {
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

    // Compare actual pixels against the same location with data marks hidden. This includes the
    // dock's gradient layers, alpha, and any inherited opacity instead of assuming a page color.
    const markPoints = await collectMarkPoints(chart);
    const seriesCount = await chart.locator('.chart-series').count();
    expect(markPoints).toHaveLength(seriesCount);
    await hideSeriesForBaseline(chart);
    try {
      const contrastBaseline = await page.screenshot({ animations: 'disabled' });
      for (let i = 0; i < seriesCount; i++) {
        const result = await renderedContrast(page, chart, contrastBaseline, i, markPoints);
        expect(result.samples, `series ${i} must have solid rendered samples at ${markPoints[i].length} points`).toBeGreaterThan(0);
        expect(result.minimumRatio, `series ${i} rendered contrast: ${JSON.stringify(result.weakest)}`).toBeGreaterThanOrEqual(3);
      }

      // Deliberately regress a mark to 2% opacity. The screenshot-based checker must reject it.
      const firstHistIndex = await chart.locator('.chart-series--hist').first().evaluate((node) =>
        [...node.parentElement.querySelectorAll('.chart-series')].indexOf(node));
      const regressed = await renderedContrast(page, chart, contrastBaseline, firstHistIndex, markPoints, '0.02');
      expect(() => assertRenderedContrast(regressed)).toThrow(/no solid glyph pixels|below 3:1/);
    } finally {
      await restoreSeries(chart);
    }
  });
}
