import { expect, test } from '@playwright/test';

// #337: measure the four acceptance screens, including SVG/KaTeX text and pixels sampled over their actual panels.
test.describe.configure({ timeout: 90_000 });

const screens = [
  { name: 'home', route: '/#orbit/variables', ready: '.orbit-heading h1' },
  {
    name: 'Distribution Explorer',
    route: '/#station/distribution?seed=12&law=0&a=2&sigma=1.5&n=2000',
    ready: 'figure.chart svg .chart-axis text',
  },
  {
    name: 'CLT station',
    route: '/#station/clt?seed=3&view=0&law=1&n=12',
    ready: 'figure.chart svg .chart-axis text',
  },
  { name: 'lecture 1', route: '/#lecture/1/1', ready: '#lecture-step-title' },
];

async function collectVisibleText(page, addFixtures = false) {
  return page.evaluate((includeFixtures) => {
    const px = (value) => Number.parseFloat(value) || 0;
    if (includeFixtures) {
      const fixture = document.createElement('div');
      fixture.dataset.readabilityFixture = '';
      fixture.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;font:13px Arial;color:#fff';
      fixture.innerHTML = '<span>VISIBLE FILTER FIXTURE</span><div hidden>HIDDEN FILTER FIXTURE</div><div style="opacity:0">ZERO OPACITY FILTER FIXTURE</div><div style="position:relative;width:1px;height:1px;overflow:hidden"><span style="position:absolute;left:10px;top:0">CLIPPED FILTER FIXTURE</span></div><div class="orbital-beacons" aria-hidden="true"><i>+</i><i>*</i></div><span class="katex-html">VISIBLE MATH X PLUS Y</span><div class="katex" data-readability-math-ink style="position:fixed;left:200px;top:100px;width:140px;height:60px;box-sizing:border-box;padding:4px;background:#fff;color:#000;font:20px Arial"><span style="position:relative;display:inline-block;width:124px;height:48px"><span style="position:absolute;left:0;top:18px;color:#000">VISIBLE MATH INK</span><span style="position:absolute;left:0;top:8px;width:100px;border-top:2px solid #000"></span><span style="position:absolute;left:0;top:36px;width:80px;border-bottom:2px solid #000"></span></span></div><div data-readability-negative style="position:fixed;left:6px;top:20px;padding:2px;background:#444;color:#444;font:12px Arial"><span>LOW CONTRAST NEGATIVE FIXTURE</span></div><div data-readability-negative style="position:fixed;left:6px;top:52px;padding:2px;background:#444"><select id="low-contrast-select-fixture" style="appearance:none;width:104px;padding:5px 18px 5px 4px;border:0;background:#444;color:#444;font:12px Arial"><option>LOW CONTRAST SELECT</option></select></div><div style="position:fixed;left:360px;top:20px;width:140px;height:28px;background:#444;color:#fff;font:12px Arial"><span>OPAQUE COVER TARGET</span><div data-readability-occlusion style="position:absolute;inset:0;z-index:1;background:#080808;pointer-events:none"><span>OPAQUE CUE LABEL</span></div></div><div style="position:fixed;left:510px;top:20px;width:170px;height:28px;background:#444;color:#fff;font:12px Arial"><span>SEMITRANSPARENT COVER TARGET</span><div data-readability-occlusion style="position:absolute;inset:0;z-index:1;background:rgba(0,0,0,.94);pointer-events:none"></div></div>';
      document.body.append(fixture);
    }
    const view = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    const occlusionAt = (element, point) => {
      const ancestors = new Set();
      for (let node = element.parentElement; node; node = node.parentElement) ancestors.add(node);
      for (const overlay of document.querySelectorAll('.scene-dock-cue, [data-readability-occlusion]')) {
        if (overlay.contains(element) || !ancestors.has(overlay.parentElement)) continue;
        const style = getComputedStyle(overlay);
        if (style.display === 'none' || style.visibility !== 'visible' || Number(style.opacity) === 0) continue;
        if (style.position === 'static' || Number.parseInt(style.zIndex, 10) <= 0) continue;
        const box = overlay.getBoundingClientRect();
        if (point.x < box.left || point.x >= box.right || point.y < box.top || point.y >= box.bottom) continue;
        const color = style.backgroundColor.match(/rgba?\(([^)]+)\)/i);
        const values = color?.[1].split(/[\s,/]+/).filter(Boolean) ?? [];
        const alphaToken = values[3];
        let alpha = alphaToken === undefined ? 1 : alphaToken.endsWith('%') ? Number.parseFloat(alphaToken) / 100 : Number(alphaToken);
        for (let node = overlay; node && node !== document.documentElement; node = node.parentElement) alpha *= Number(getComputedStyle(node).opacity);
        if (style.backgroundImage !== 'none' || !Number.isFinite(alpha)) return 'uncertain';
        if (alpha >= 1) return 'opaque';
        if (alpha > 0) return 'uncertain';
      }
      return 'none';
    };
    const pointIsPainted = (element, point) => {
      if (occlusionAt(element, point) === 'opaque') return false;
      const ownOverlay = element.closest('.scene-dock-cue, [data-readability-occlusion]');
      if (ownOverlay?.contains(element)) {
        const box = ownOverlay.getBoundingClientRect();
        if (point.x >= box.left && point.x < box.right && point.y >= box.top && point.y < box.bottom) return true;
      }
      const top = document.elementFromPoint(point.x, point.y);
      return Boolean(top && (top === element || top.contains(element) || element.contains(top)));
    };
    const pointsFor = (element, rects) => rects.flatMap((rect) => [0.15, 0.5, 0.85].map((fraction) => ({
      x: rect.left + (rect.right - rect.left) * fraction,
      y: rect.top + (rect.bottom - rect.top) / 2,
    })).filter((point) => pointIsPainted(element, point)).map((point) => ({ ...point, uncertain: occlusionAt(element, point) === 'uncertain' })));
    const visibleRects = (element, rects) => {
      let opacity = 1;
      for (let node = element; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse' || style.contentVisibility === 'hidden') {
          return { opacity: 0, rects: [] };
        }
        opacity *= Number(style.opacity);
        if (opacity === 0) return { opacity, rects: [] };
      }

      let clipped = rects.map((rect) => ({ left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }));
      for (let node = element; node && clipped.length; node = node.parentElement) {
        const style = getComputedStyle(node);
        const box = node.getBoundingClientRect();
        const clipX = /^(hidden|clip|scroll|auto)$/.test(style.overflowX);
        const clipY = /^(hidden|clip|scroll|auto)$/.test(style.overflowY);
        if (!clipX && !clipY) continue;
        const left = box.left + node.clientLeft;
        const top = box.top + node.clientTop;
        const right = left + node.clientWidth;
        const bottom = top + node.clientHeight;
        clipped = clipped.map((rect) => ({
          left: clipX ? Math.max(rect.left, left) : rect.left,
          right: clipX ? Math.min(rect.right, right) : rect.right,
          top: clipY ? Math.max(rect.top, top) : rect.top,
          bottom: clipY ? Math.min(rect.bottom, bottom) : rect.bottom,
        })).filter((rect) => rect.right > rect.left && rect.bottom > rect.top);
      }
      clipped = clipped.map((rect) => ({
        left: Math.max(rect.left, view.left), right: Math.min(rect.right, view.right),
        top: Math.max(rect.top, view.top), bottom: Math.min(rect.bottom, view.bottom),
      })).filter((rect) => rect.right > rect.left && rect.bottom > rect.top);
      // Geometry alone counts text under the station/lecture dock. Keep only fragments with a hit-test point
      // on the element's painted layer; this preserves active panel/header/footer labels and drops occluded home art.
      clipped = clipped.filter((rect) => [0.15, 0.5, 0.85].some((fraction) => pointIsPainted(element, {
        x: rect.left + (rect.right - rect.left) * fraction,
        y: rect.top + (rect.bottom - rect.top) / 2,
      })));
      return { opacity, rects: clipped };
    };

    const describe = (element) => {
      const classes = typeof element.className === 'string' ? element.className.trim().split(/\s+/).filter(Boolean).slice(0, 3) : [];
      return `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''}${classes.map((name) => `.${name}`).join('')}`;
    };
    const opacityGroups = (element) => {
      const groups = [];
      for (let node = element; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (Number(style.opacity) < 1 && (style.backgroundColor !== 'rgba(0, 0, 0, 0)' || style.backgroundImage !== 'none')) groups.push(describe(node));
      }
      return groups;
    };
    const isControlText = (element) => Boolean(element.closest('a,button,label,select,textarea,[role="button"],[role="tab"],summary'));
    const isBodyText = (element) => Boolean(element.closest('p,blockquote,li,dd,dt,article,.lecture-idea,.station-notes,.first-visit'));
    const runs = [];
    const parentsToMask = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const text = node.nodeValue?.replace(/\s+/g, ' ').trim();
      const element = node.parentElement;
      if (!text || !element || element.closest('.katex-mathml')) continue;
      // This exact ornament is explicitly hidden from assistive technology; its plus/star marks are imagery, not labels.
      if (element.closest('.orbital-beacons')) continue;
      // KaTeX renders visible glyphs in .katex-html and an intentionally clipped MathML accessibility duplicate in
      // .katex-mathml. Skip only that non-visible duplicate; visible HTML math follows the same path as other text.
      if (element.closest('.sr-only,[data-visually-hidden]')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const visibility = visibleRects(element, [...range.getClientRects()]);
      if (!visibility.rects.length) continue;
      const style = getComputedStyle(element);
      const inSvg = element.namespaceURI === 'http://www.w3.org/2000/svg';
      const foreground = inSvg && style.fill !== 'none' ? style.fill : style.color;
      const probe = element.closest('[data-readability-negative]') ? 'negative-contrast' : element.closest('[data-readability-occlusion]') || element.parentElement?.querySelector(':scope > [data-readability-occlusion]') ? 'occlusion' : element.closest('[data-readability-fixture]') ? 'visibility' : null;
      const descriptor = describe(element);
      const maskId = `text-${runs.length}`;
      element.dataset.readabilityMask = maskId;
      parentsToMask.add(maskId);
      runs.push({
        text: text.slice(0, 90), selector: descriptor, fontSize: px(style.fontSize),
        foreground, opacity: visibility.opacity, opacityGroups: opacityGroups(element), control: isControlText(element), body: isBodyText(element),
        rects: visibility.rects, points: pointsFor(element, visibility.rects),
        pseudo: false, probe,
      });
    }

    // Include visible generated text, such as keyboard hints. Pseudo-element labels are not DOM text nodes.
    for (const element of document.querySelectorAll('body *')) {
      const visible = visibleRects(element, [element.getBoundingClientRect()]);
      if (!visible.rects.length) continue;
      for (const pseudo of ['::before', '::after']) {
        const style = getComputedStyle(element, pseudo);
        const content = style.content;
        if (!content || content === 'none' || content === 'normal') continue;
        // CSS content URLs/image sets are decorative imagery, not text labels. Measure literal strings,
        // generated counters and quote marks only.
        const literal = [...content.matchAll(/(["'])(.*?)\1/g)].map((match) => match[2]).join(' ').trim();
        const text = literal || (/^(counter|counters|open-quote|close-quote|no-open-quote|no-close-quote)/.test(content) ? content : '');
        if (!text) continue;
        const id = `pseudo-${runs.length}`;
        element.dataset.readabilityMask = id;
        parentsToMask.add(id);
        const foreground = style.color;
        const pseudoOpacity = Number.parseFloat(style.opacity);
        const opacity = visible.opacity * (Number.isFinite(pseudoOpacity) ? pseudoOpacity : 1);
        if (opacity <= 0) continue;
        runs.push({
          text: text.slice(0, 90), selector: `${describe(element)}${pseudo}`, fontSize: px(style.fontSize),
          foreground, opacity, opacityGroups: opacityGroups(element), control: isControlText(element), body: isBodyText(element),
          rects: visible.rects, points: pointsFor(element, visible.rects), pseudo: true,
          probe: element.closest('[data-readability-negative]') ? 'negative-contrast' : element.closest('[data-readability-fixture]') ? 'visibility' : null,
        });
      }
    }

    // Text values and placeholders are painted by the browser rather than represented by text nodes.
    for (const control of document.querySelectorAll('input:not([type="range"]):not([type="checkbox"]):not([type="radio"]),select,textarea')) {
      const value = control.tagName === 'SELECT' ? control.selectedOptions[0]?.textContent : control.value || control.placeholder;
      if (!value) continue;
      const visible = visibleRects(control, [control.getBoundingClientRect()]);
      if (!visible.rects.length) continue;
      const isPlaceholder = control.tagName !== 'SELECT' && !control.value && Boolean(control.placeholder);
      const style = getComputedStyle(control);
      const placeholderStyle = isPlaceholder ? getComputedStyle(control, '::placeholder') : null;
      const placeholderOpacity = placeholderStyle ? Number.parseFloat(placeholderStyle.opacity) : 1;
      const descriptor = describe(control);
      const maskId = `control-${runs.length}`;
      control.dataset.readabilityMask = maskId;
      parentsToMask.add(maskId);
      runs.push({
        text: String(value).slice(0, 90), selector: descriptor, fontSize: px(style.fontSize),
        foreground: placeholderStyle?.color ?? style.color,
        opacity: visible.opacity * (Number.isFinite(placeholderOpacity) ? placeholderOpacity : 1),
        opacityGroups: opacityGroups(control), control: true, body: false, probe: control.closest('[data-readability-negative]') ? 'negative-contrast' : null,
        rects: visible.rects,
        // A native select reserves its right padding for the drop-down arrow. Sampling at 85% of the box lands on the arrow glyph,
        // not under the selected text (#506: 3.18 on Windows Chrome), so a select is sampled inside its content box only.
        points: (control.tagName === 'SELECT'
          ? pointsFor(control, visible.rects.map((rect) => ({ left: Math.max(rect.left, control.getBoundingClientRect().left + px(style.paddingLeft) + px(style.borderLeftWidth)), right: Math.min(rect.right, control.getBoundingClientRect().right - px(style.paddingRight) - px(style.borderRightWidth)), top: rect.top, bottom: rect.bottom })).filter((rect) => rect.right > rect.left))
          : pointsFor(control, visible.rects).map((point) => ({ ...point, x: point.x + px(style.paddingLeft) + 3 }))),
        pseudo: false,
      });
    }

    const ticks = [...document.querySelectorAll('figure.chart .chart-axis text:not(.chart-title)')].flatMap((element) => {
      const visible = visibleRects(element, [element.getBoundingClientRect()]);
      if (!visible.rects.length) return [];
      const style = getComputedStyle(element), rect = element.getBoundingClientRect();
      return [{
        text: element.textContent.trim(), selector: describe(element), fontSize: px(style.fontSize),
        physicalHeight: rect.height * devicePixelRatio,
      }];
    });

    const visibilityFixture = {
      visibleFound: runs.some((run) => run.text.includes('VISIBLE FILTER FIXTURE')),
      hiddenFound: runs.some((run) => /HIDDEN|ZERO OPACITY|CLIPPED FILTER FIXTURE/.test(run.text)),
      decorativeBeaconsIgnored: !runs.some((run) => ['+', '*'].includes(run.text)),
      visibleMathFound: runs.some((run) => run.text.includes('VISIBLE MATH X PLUS Y')),
      mathInkFixtureFound: runs.some((run) => run.text.includes('VISIBLE MATH INK')),
      opaqueCoveredTextExcluded: !runs.some((run) => run.text.includes('OPAQUE COVER TARGET')),
      opaqueCueLabelFound: runs.some((run) => run.text.includes('OPAQUE CUE LABEL')),
      semitransparentTextFound: runs.some((run) => run.text.includes('SEMITRANSPARENT COVER TARGET')),
    };
    return { runs, ticks, parentCount: parentsToMask.size, visibilityFixture };
  }, addFixtures);
}

async function captureBackground(page) {
  const style = await page.addStyleTag({ content: `
    [data-readability-mask] {
      color: transparent !important;
      -webkit-text-fill-color: transparent !important;
      text-decoration-color: transparent !important;
      text-shadow: none !important;
      fill: transparent !important;
      stroke: transparent !important;
    }
    [data-readability-mask]::before,
    [data-readability-mask]::after {
      color: transparent !important;
      -webkit-text-fill-color: transparent !important;
      text-shadow: none !important;
    }
    [data-readability-mask]::placeholder {
      color: transparent !important;
      -webkit-text-fill-color: transparent !important;
    }
    /* KaTeX's fraction/overline rules are borders, and radical glyphs may be SVG strokes rather than text.
       Mask all KaTeX ink while leaving backgrounds/selection plates intact for the actual backdrop sample. */
    .katex, .katex * {
      color: transparent !important;
      -webkit-text-fill-color: transparent !important;
      text-decoration-color: transparent !important;
      text-shadow: none !important;
      fill: transparent !important;
      stroke: transparent !important;
      border-color: transparent !important;
    }
    .katex::before, .katex::after, .katex *::before, .katex *::after {
      color: transparent !important;
      -webkit-text-fill-color: transparent !important;
      text-shadow: none !important;
      fill: transparent !important;
      stroke: transparent !important;
      border-color: transparent !important;
    }
  ` });
  try {
    return await page.screenshot({ animations: 'disabled' });
  } finally {
    await page.evaluate(() => document.querySelectorAll('[data-readability-mask]').forEach((element) => delete element.dataset.readabilityMask));
    await style.evaluate((element) => element.remove());
  }
}

async function measureMathInkResidue(page, png) {
  return page.evaluate(async (bytes) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const width = bitmap.width, scaleX = width / innerWidth, scaleY = bitmap.height / innerHeight;
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(bitmap, 0, 0);
    const pixels = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    bitmap.close();
    let residue = 0;
    for (let y = Math.floor(100 * scaleY); y < Math.ceil(160 * scaleY); y++) {
      for (let x = Math.floor(200 * scaleX); x < Math.ceil(340 * scaleX); x++) {
        const offset = (y * width + x) * 4;
        if (pixels[offset] < 250 || pixels[offset + 1] < 250 || pixels[offset + 2] < 250) residue++;
      }
    }
    return residue;
  }, Array.from(png));
}

async function measureContrast(page, png, runs) {
  return page.evaluate(async ({ bytes, items }) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const width = bitmap.width, height = bitmap.height;
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(bitmap, 0, 0);
    const pixels = context.getImageData(0, 0, width, height).data;
    bitmap.close();
    const colorParts = (value) => {
      const match = value.match(/rgba?\(([^)]+)\)/i);
      if (!match) return null;
      const parts = match[1].split(/[\s,/]+/).filter(Boolean);
      const channels = parts.slice(0, 3).map((part) => part.endsWith('%') ? Number.parseFloat(part) * 2.55 : Number(part));
      const alpha = parts[3] === undefined ? 1 : parts[3].endsWith('%') ? Number.parseFloat(parts[3]) / 100 : Number(parts[3]);
      return parts.length >= 3 && channels.every(Number.isFinite) && Number.isFinite(alpha) && alpha >= 0 && alpha <= 1
        ? [...channels, alpha]
        : null;
    };
    const luminance = ([r, g, b]) => {
      const linear = (channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    };
    const scaleX = width / innerWidth, scaleY = height / innerHeight;
    const samples = [];
    const unmeasurable = [];
    for (const item of items) {
      if (item.opacityGroups.length) {
        unmeasurable.push({ selector: item.selector, text: item.text, reason: 'opacity group has its own background; flattened screenshot backdrop cannot isolate group composition', opacityGroups: item.opacityGroups });
        continue;
      }
      const foreground = colorParts(item.foreground);
      if (!foreground) {
        unmeasurable.push({ selector: item.selector, text: item.text, foreground: item.foreground });
        continue;
      }
      const alpha = foreground[3] * item.opacity;
      if (alpha <= 0) {
        unmeasurable.push({ selector: item.selector, text: item.text, foreground: item.foreground, reason: 'fully transparent foreground' });
        continue;
      }
      for (const point of item.points) {
        if (point.uncertain) {
          unmeasurable.push({ selector: item.selector, text: item.text, reason: 'text is under a known partially transparent overlay', probe: item.probe });
          continue;
        }
        const x = Math.floor(point.x * scaleX), y = Math.floor(point.y * scaleY);
        if (x < 0 || y < 0 || x >= width || y >= height) {
          unmeasurable.push({ selector: item.selector, text: item.text, reason: 'contrast sample outside screenshot' });
          continue;
        }
        const offset = (y * width + x) * 4;
        const background = [pixels[offset], pixels[offset + 1], pixels[offset + 2]];
        const rendered = foreground.slice(0, 3).map((channel, index) => alpha * channel + (1 - alpha) * background[index]);
        const fgLum = luminance(rendered), bgLum = luminance(background);
        samples.push({
          selector: item.selector, text: item.text, ratio: (Math.max(fgLum, bgLum) + 0.05) / (Math.min(fgLum, bgLum) + 0.05),
          background, foreground: item.foreground, body: item.body, control: item.control, probe: item.probe,
        });
      }
    }
    const minimum = (predicate) => samples.filter(predicate).reduce((min, sample) => Math.min(min, sample.ratio), Infinity);
    const weakest = (predicate) => samples.filter(predicate).sort((a, b) => a.ratio - b.ratio).slice(0, 12);
    const appSamples = samples.filter((sample) => !sample.probe);
    const negativeSamples = samples.filter((sample) => sample.probe === 'negative-contrast');
    const occlusionSamples = samples.filter((sample) => sample.probe === 'occlusion');
    const minimumOf = (source) => source.reduce((min, sample) => Math.min(min, sample.ratio), Infinity);
    return {
      sampleCount: appSamples.length,
      minimumRatio: minimumOf(appSamples),
      minimumBodyOrControlRatio: minimum((sample) => !sample.probe && (sample.body || sample.control)),
      negativeFixtureRatio: minimumOf(negativeSamples),
      negativeFixtureSamples: negativeSamples.length,
      negativeSelectRatio: negativeSamples.filter((sample) => sample.selector.startsWith('select#low-contrast-select-fixture')).reduce((min, sample) => Math.min(min, sample.ratio), Infinity),
      occlusionFixtureSamples: occlusionSamples.length,
      occlusionFixtureUnmeasurable: unmeasurable.filter((item) => item.probe === 'occlusion'),
      unmeasurable,
      weakest: appSamples.sort((a, b) => a.ratio - b.ratio).slice(0, 12),
    };
  }, { bytes: Array.from(png), items: runs });
}

for (const screen of screens) {
  test(`${screen.name} keeps visible text readable at 1366x768`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => localStorage.setItem('statum-lab:lang', 'en'));
    await page.goto(screen.route);
    await expect(page.locator(screen.ready).first()).toBeVisible({ timeout: 20_000 });
    if (screen.name === 'lecture 1') {
      await expect(page.locator('[data-testid="lecture-player"] .lecture-idea')).toBeVisible();
    }
    if (screen.name === 'Distribution Explorer' || screen.name === 'CLT station') {
      await expect(page.locator('figure.chart svg .chart-axis text').first()).toBeVisible();
      const cue = page.getByTestId('scene-dock-cue');
      await expect(cue, `${screen.name} fixture should exercise the visible dock cue`).toBeVisible();
      await expect(cue, `${screen.name} dock cue should obscure covered text with an opaque panel band`).toHaveCSS('background-image', 'none');
    }
    await page.evaluate(() => document.fonts.ready);

    const measurement = await collectVisibleText(page);
    const appRuns = measurement.runs.filter((run) => !run.probe);
    const tooSmall = appRuns.filter((run) => run.fontSize < 11);
    const bodyOrControlTooSmall = appRuns.filter((run) => (run.body || run.control) && run.fontSize < 12);
    const tickFailures = measurement.ticks.filter((tick) => tick.fontSize < 11 || tick.physicalHeight < 11);
    const needsTicks = screen.name === 'Distribution Explorer' || screen.name === 'CLT station';

    const backgroundPng = await captureBackground(page);
    const contrast = await measureContrast(page, backgroundPng, measurement.runs);
    const probePage = await page.context().newPage();
    let probeMeasurement, probeContrast, probeMathInkResidue;
    try {
      await probePage.setViewportSize({ width: 1366, height: 768 });
      await probePage.setContent('<!doctype html><html><body style="margin:0;background:#fff;color:#111;font:13px Arial"></body></html>');
      probeMeasurement = await collectVisibleText(probePage, true);
      const probeBackground = await captureBackground(probePage);
      probeContrast = await measureContrast(probePage, probeBackground, probeMeasurement.runs);
      probeMathInkResidue = await measureMathInkResidue(probePage, probeBackground);
    } finally {
      await probePage.close();
    }
    const diagnostics = {
      screen: screen.name,
      contrastMethod: 'Computed foreground with pseudo/placeholder alpha and ancestor opacity composited over screenshot pixels with text masked; covered points under a known solid opaque cue are excluded, while translucent overlays and gradients are reported unmeasurable.',
      visibleTextRuns: appRuns.length,
      minComputedFontPx: appRuns.length ? Math.min(...appRuns.map((run) => run.fontSize)) : null,
      fontFailures: tooSmall,
      bodyControlFailures: bodyOrControlTooSmall,
      ticks: measurement.ticks,
      tickFailures,
      contrast: {
        sampleCount: contrast.sampleCount,
        minimumRatio: contrast.minimumRatio,
        minimumBodyOrControlRatio: contrast.minimumBodyOrControlRatio,
        negativeFixtureRatio: contrast.negativeFixtureRatio,
        negativeFixtureSamples: contrast.negativeFixtureSamples,
        unmeasurable: contrast.unmeasurable,
        weakest: contrast.weakest,
      },
      visibilityFixture: probeMeasurement.visibilityFixture,
      contrastProbe: { sameColorRatio: probeContrast.negativeFixtureRatio, samples: probeContrast.negativeFixtureSamples },
      mathInkResiduePixels: probeMathInkResidue,
    };
    await test.info().attach(`${screen.name}-readability-diagnostics.json`, {
      body: JSON.stringify(diagnostics, null, 2), contentType: 'application/json',
    });
    console.info(`READABILITY_DIAGNOSTICS ${JSON.stringify({
      screen: screen.name,
      runCount: appRuns.length,
      smallCount: tooSmall.length,
      smallest: [...tooSmall].sort((a, b) => a.fontSize - b.fontSize).slice(0, 8).map(({ selector, text, fontSize }) => ({ selector, text, fontSize })),
      bodyControlSmallCount: bodyOrControlTooSmall.length,
      tickCount: measurement.ticks.length,
      tickFailures,
      contrastSamples: contrast.sampleCount,
      minimumRatio: contrast.minimumRatio,
      weakest: contrast.weakest,
      unmeasurable: contrast.unmeasurable.slice(0, 16),
      unmeasurableCount: contrast.unmeasurable.length,
    })}`);

    // Report every defect in one run; assert only after font, tick and contrast diagnostics are complete.
    expect(appRuns.length, 'the scanner should find visible application text').toBeGreaterThan(0);
    expect(probeMeasurement.visibilityFixture.visibleFound, 'visible filter fixture should be found').toBe(true);
    expect(probeMeasurement.visibilityFixture.hiddenFound, 'hidden, transparent and clipped fixtures should be excluded').toBe(false);
    expect(probeMeasurement.visibilityFixture.decorativeBeaconsIgnored, 'only the explicitly decorative star beacons should be omitted').toBe(true);
    expect(probeMeasurement.visibilityFixture.visibleMathFound, 'visible KaTeX HTML remains in scope').toBe(true);
    expect(probeMeasurement.visibilityFixture.mathInkFixtureFound, 'the overline/fraction ink fixture is visible to the scanner').toBe(true);
    expect(probeMeasurement.visibilityFixture.opaqueCoveredTextExcluded, 'fully opaque overlay should hide covered text from the visible text scanner').toBe(true);
    expect(probeMeasurement.visibilityFixture.opaqueCueLabelFound, 'the opaque overlay label remains visible to the scanner').toBe(true);
    expect(probeMeasurement.visibilityFixture.semitransparentTextFound, 'text beneath a semitransparent overlay stays in scanner scope').toBe(true);
    expect(probeMathInkResidue, 'masked KaTeX glyphs and border rules must leave only the white backdrop').toBe(0);
    expect(probeContrast.negativeFixtureSamples, 'the low-contrast fixture should be sampled').toBeGreaterThan(0);
    expect(probeContrast.negativeFixtureRatio, 'the low-contrast fixture proves the checker rejects same-color text').toBeCloseTo(1, 5);
    expect(probeContrast.negativeSelectRatio, 'a native select with same-color text is sampled under its text and rejected by the 4.5:1 threshold (#506)').toBeCloseTo(1, 5);
    expect(probeContrast.occlusionFixtureSamples, 'the semitransparent overlay fixture must produce text contrast samples').toBeGreaterThan(0);
    expect(probeContrast.occlusionFixtureUnmeasurable.some((item) => item.text.includes('SEMITRANSPARENT COVER TARGET')), 'a nearly opaque overlay must be reported as unmeasurable instead of passing from the flattened screenshot backdrop').toBe(true);
    expect.soft(contrast.unmeasurable, `visible text contrast unmeasurable: ${JSON.stringify(contrast.unmeasurable.slice(0, 12))}`).toEqual([]);
    if (needsTicks) expect.soft(measurement.ticks.length, 'station chart tick selector must find chart labels').toBeGreaterThan(0);
    expect.soft(tooSmall.length, `visible application text under 11px: ${JSON.stringify(tooSmall.slice(0, 14).map(({ selector, text, fontSize }) => ({ selector, text, fontSize })))}`).toBe(0);
    expect.soft(bodyOrControlTooSmall.length, `body/control text under 12px: ${JSON.stringify(bodyOrControlTooSmall.slice(0, 14).map(({ selector, text, fontSize }) => ({ selector, text, fontSize })))}`).toBe(0);
    expect.soft(tickFailures.length, `chart ticks below computed or physical 11px: ${JSON.stringify(tickFailures)}`).toBe(0);
    expect.soft(contrast.sampleCount, 'visible application text contrast samples').toBeGreaterThan(0);
    expect.soft(contrast.minimumRatio, `text contrast below 4.5:1: ${JSON.stringify(contrast.weakest)}`).toBeGreaterThanOrEqual(4.5);
  });
}

// The SVG charts scale their viewBox with the available CSS width; keep their tick labels at a physical 11px on phones too.
for (const screen of screens.filter((item) => item.name === 'Distribution Explorer' || item.name === 'CLT station')) {
  test.describe(`${screen.name} responsive chart ticks`, () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test('keeps phone ticks readable without overflow and restores desktop drawing width', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript(() => localStorage.setItem('statum-lab:lang', 'en'));
      await page.goto(screen.route);
      await expect(page.locator(screen.ready).first()).toBeVisible({ timeout: 20_000 });
      await page.evaluate(() => document.fonts.ready);
      const touchContext = await page.evaluate(() => ({
        maxTouchPoints: navigator.maxTouchPoints,
        coarsePointer: matchMedia('(pointer: coarse)').matches,
      }));
      expect(touchContext.maxTouchPoints, 'phone project must expose real touch capability').toBeGreaterThan(0);
      expect(touchContext.coarsePointer, 'phone project must use a coarse pointer').toBe(true);
      const primaryChart = page.locator('figure.chart').first().locator(':scope > svg');
      const phoneViewBoxWidth = await primaryChart.evaluate((svg) => svg.viewBox.baseVal.width);
      const measurement = await collectVisibleText(page);
      const tickFailures = measurement.ticks.filter((tick) => tick.fontSize < 11 || tick.physicalHeight < 11);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      console.info(`PHONE_TICK_DIAGNOSTICS ${JSON.stringify({
        screen: screen.name,
        viewport: { width: 390, height: 844 },
        ticks: measurement.ticks,
        tickFailures,
        overflow,
      })}`);
      expect(measurement.ticks.length, 'phone chart tick selector must find chart labels').toBeGreaterThan(0);
      expect(tickFailures, `phone chart ticks below computed or physical 11px: ${JSON.stringify(tickFailures)}`).toEqual([]);
      expect(overflow, 'phone route must not create horizontal page overflow').toBe(false);

      await page.setViewportSize({ width: 1366, height: 768 });
      await page.waitForFunction((minimumWidth) => {
        const svg = document.querySelector('figure.chart > svg');
        return svg?.viewBox.baseVal.width > minimumWidth;
      }, phoneViewBoxWidth);
      const desktopViewBoxWidth = await primaryChart.evaluate((svg) => svg.viewBox.baseVal.width);
      expect(desktopViewBoxWidth, 'desktop drawing width must grow with available space and remain capped').toBeGreaterThan(phoneViewBoxWidth);
    });
  });
}
