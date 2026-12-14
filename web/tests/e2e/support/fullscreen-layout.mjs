// #95: the fullscreen checks, as plain functions.
//
// `measureFullscreen` and `installEarthCameraProbe` run in the page: a spec hands them to `page.evaluate` /
// `page.addInitScript`, which serialise the function's source, so each is self-contained (no imports, no module
// scope). Their last parameter is the window they read; in the page it defaults to `globalThis`, and the unit test
// (tests/unit/fullscreen-layout.test.mjs) passes a small fake window instead. `fullscreenProblems` and
// `summaryNamePattern` run in node.

/** The three desktop sizes of the owner's fullscreen rule (#95). */
export const FULLSCREEN_VIEWPORTS = [
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
  { width: 3840, height: 2160 },
];

/** What the app calls its parts: the scene element, and the home-card summary that is clamped on purpose (#462, #497). */
export const LAYOUT_OPTIONS = { scene: 'orbital-field', clamped: 'station-card-summary', limit: 40 };

/** Most lines a home-card summary may show (captain's clarification on #95; supersedes the three lines of #218). */
export const SUMMARY_LINES = 2;

/**
 * Measures the page against the fullscreen rule. Returns plain data:
 * - `viewport`, `document` (the scrolling element's scroll and client sizes): no scrollbar, nothing to scroll;
 * - `scene`: the box of the scene element (`options.scene` is its class), or null;
 * - `framed`: elements that draw a border or outline around the scene: the scene and its ancestors, and any element
 *   (or its ::before/::after) whose box reaches all four edges of the viewport;
 * - `clipped`: text whose glyph boxes are cut, each with the box that cuts it. A box cuts text when it hides overflow
 *   (`hidden`/`clip`) on an axis and is on the text's containing-block chain (an absolutely or fixed placed element
 *   escapes ancestors that are not its containing block). A scroll container (`auto`/`scroll`) makes its content
 *   reachable, so text inside one is not checked against it or anything above it on that axis. Text that straddles an
 *   edge of the viewport is cut by the viewport (text wholly off screen, like the unfocused skip link, is not).
 *   Text that runs out of a visible control (a button, tab or link with a border or background) spills from it.
 *   Hidden text is skipped: display/visibility/opacity, `hidden`, `inert` (the background behind an open dock), and
 *   visually-hidden boxes (1x1 CSS px with clipping, the sr-only pattern).
 * - `summaries`: the clamped home-card summaries (`options.clamped` is their class), which are left out of `clipped`:
 *   their station id, line clamp, display, overflow, height and full plain text (formulas as their MathML reading).
 */
export function measureFullscreen(options, win = globalThis) {
  const { scene: sceneClass, clamped: clampedClass, limit = 40 } = options;
  const doc = win.document;
  const W = win.innerWidth;
  const H = win.innerHeight;
  const TOL = 1;
  const EDGE = 16;
  const style = (el, pseudo) => win.getComputedStyle(el, pseudo);
  const num = (v) => Number.parseFloat(v) || 0;
  const round = (v) => Math.round(v * 100) / 100;
  const classOf = (el) => (el.getAttribute && el.getAttribute('class')) || '';
  const hasClass = (el, name) => classOf(el).split(/\s+/).includes(name);
  const label = (el) => {
    const classes = classOf(el).trim().split(/\s+/).filter(Boolean).slice(0, 3);
    return `${el.localName}${el.id ? `#${el.id}` : ''}${classes.map((c) => `.${c}`).join('')}`;
  };
  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  };
  const clear = (color) => !color || color === 'transparent' || /^rgba\(.*,\s*0\)$/.test(color) || /\/\s*0\)$/.test(color);
  const paintedEdges = (s) => {
    const edges = ['Top', 'Right', 'Bottom', 'Left'].filter((side) => num(s[`border${side}Width`]) > 0
      && !['none', 'hidden'].includes(s[`border${side}Style`]) && !clear(s[`border${side}Color`]));
    if (s.outlineStyle && s.outlineStyle !== 'none' && num(s.outlineWidth) > 0 && !clear(s.outlineColor)) edges.push('outline');
    return edges.map((e) => e.toLowerCase());
  };
  const shown = (s) => s.display !== 'none' && s.visibility === 'visible';

  const result = {
    viewport: { width: W, height: H },
    document: (() => {
      const root = doc.scrollingElement || doc.documentElement;
      return { scrollWidth: root.scrollWidth, scrollHeight: root.scrollHeight, clientWidth: root.clientWidth, clientHeight: root.clientHeight };
    })(),
    scene: null,
    framed: [],
    clipped: [],
    clippedTotal: 0,
    summaries: [],
  };
  const framedSeen = new Set();
  const pseudoSeen = new Map();
  const frame = (el, why) => {
    const s = style(el);
    if (!shown(s)) return;
    const own = paintedEdges(s);
    if (own.length && !framedSeen.has(el)) {
      framedSeen.add(el);
      result.framed.push({ box: label(el), edges: own, why });
    }
    for (const pseudo of ['::before', '::after']) {
      const p = style(el, pseudo);
      if (!p || !p.content || p.content === 'none' || p.content === 'normal' || !shown(p)) continue;
      const edges = paintedEdges(p);
      const seen = pseudoSeen.get(el) || new Set();
      pseudoSeen.set(el, seen);
      if (!edges.length || seen.has(pseudo)) continue;
      seen.add(pseudo);
      result.framed.push({ box: `${label(el)}${pseudo}`, edges, why });
    }
  };
  const covers = (r) => r.left <= EDGE && r.top <= EDGE && r.right >= W - EDGE && r.bottom >= H - EDGE;

  // Plain text of an element as assistive technology reads it: no aria-hidden parts, no TeX annotation.
  const plain = (el) => {
    let out = '';
    for (const node of el.childNodes) {
      if (node.nodeType === 3) out += node.data;
      else if (node.nodeType === 1 && node.getAttribute('aria-hidden') !== 'true' && node.localName !== 'annotation') out += plain(node);
    }
    return out;
  };
  const normal = (text) => text.replace(/\s+/g, ' ').trim();

  // Why an element's text is not on screen to be read, if it is not (memoised: many text nodes share ancestors).
  const hiddenMemo = new Map();
  const hiddenWhy = (el) => {
    if (!el || el.nodeType !== 1) return null;
    if (hiddenMemo.has(el)) return hiddenMemo.get(el);
    const s = style(el);
    let why = null;
    if (el.hasAttribute('hidden') || el.hasAttribute('inert')) why = 'attribute';
    else if (s.display === 'none' || Number(s.opacity) === 0) why = 'style';
    else {
      const r = el.getBoundingClientRect();
      const clipping = /^(hidden|clip)$/.test(s.overflowX) || /^(hidden|clip)$/.test(s.overflowY)
        || (s.clip && s.clip !== 'auto') || (s.clipPath && s.clipPath !== 'none');
      // KaTeX's hidden MathML copy is 1x1 CSS px (clip-path: inset(50%)); a scaled ancestor (the dock) makes its box a bit larger.
      // The size KaTeX sets is in CSS px: the dock and the 4K zoom scale the box, so the computed size counts too.
      const tiny = (r.width <= 2 && r.height <= 2) || (num(s.width) <= 1 && num(s.height) <= 1 && s.position === 'absolute');
      if (tiny && clipping) why = 'visually-hidden';
    }
    why ||= hiddenWhy(el.parentElement);
    hiddenMemo.set(el, why);
    return why;
  };
  const skipTags = new Set(['script', 'style', 'noscript', 'template', 'title', 'annotation', 'desc', 'metadata']);
  // The element whose box next clips `el`'s box: its parent, or for a placed element its containing block.
  const makesFixedBlock = (s) => (s.transform && s.transform !== 'none') || (s.filter && s.filter !== 'none')
    || (s.perspective && s.perspective !== 'none') || /\b(paint|layout|strict|content)\b/.test(s.contain || '');
  const nextClipper = (el, s) => {
    if (s.position === 'fixed') {
      for (let node = el.parentElement; node; node = node.parentElement) if (makesFixedBlock(style(node))) return node;
      return null;
    }
    if (s.position === 'absolute') {
      for (let node = el.parentElement; node; node = node.parentElement) {
        const ns = style(node);
        if (ns.position !== 'static' || makesFixedBlock(ns)) return node;
      }
      return null;
    }
    return el.parentElement;
  };
  const outside = (rects, box, x, y) => rects.some((r) => (x && (r.left < box.left - TOL || r.right > box.right + TOL))
    || (y && (r.top < box.top - TOL || r.bottom > box.bottom + TOL)));
  const isControl = (el) => ['button', 'select', 'a'].includes(el.localName)
    || ['button', 'tab'].includes(el.getAttribute('role'));
  const record = (entry) => {
    result.clippedTotal++;
    if (result.clipped.length < limit) result.clipped.push(entry);
  };

  const checkText = (node, el) => {
    if (skipTags.has(el.localName) || style(el).visibility !== 'visible' || hiddenWhy(el)) return;
    let ariaHidden = false;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      if (clampedClass && hasClass(n, clampedClass)) return; // measured as a summary instead
      if (n.getAttribute('aria-hidden') === 'true') ariaHidden = true;
    }
    const range = doc.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
    if (!rects.length) return;
    const text = normal(node.data).slice(0, 100);
    let scrollX = false;
    let scrollY = false;
    for (let box = el; box && box !== doc.documentElement;) {
      const s = style(box);
      scrollX ||= /^(auto|scroll)$/.test(s.overflowX);
      scrollY ||= /^(auto|scroll)$/.test(s.overflowY);
      const x = !scrollX && /^(hidden|clip)$/.test(s.overflowX);
      const y = !scrollY && /^(hidden|clip)$/.test(s.overflowY);
      if (x || y) {
        const r = rectOf(box);
        if (!r.width || !r.height) return; // a zero-size clipping box hides its text on purpose
        if (outside(rects, r, x, y)) {
          record({ text, box: label(box), kind: 'clipped', axis: outside(rects, r, x, false) ? 'x' : 'y' });
          return;
        }
      }
      box = nextClipper(box, s);
    }
    if (!ariaHidden) {
      const straddles = (lo, hi, size) => (lo < -TOL && hi > 0) || (hi > size + TOL && lo < size);
      const x = !scrollX && rects.some((r) => straddles(r.left, r.right, W));
      const y = !scrollY && rects.some((r) => straddles(r.top, r.bottom, H));
      if (x || y) {
        record({ text, box: 'viewport', kind: 'clipped', axis: x ? 'x' : 'y' });
        return;
      }
    }
    let control = null;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) if (isControl(n)) { control = n; break; }
    if (control) {
      const s = style(control);
      const boxed = !['inline', 'contents'].includes(s.display) && (!clear(s.backgroundColor) || paintedEdges(s).length > 0);
      if (boxed) {
        const r = rectOf(control);
        if (outside(rects, r, true, true)) record({ text, box: label(control), kind: 'spill', axis: outside(rects, r, true, false) ? 'x' : 'y' });
      }
    }
  };

  const walk = (el) => {
    const r = rectOf(el);
    if (!result.scene && sceneClass && hasClass(el, sceneClass)) {
      result.scene = { x: round(r.left), y: round(r.top), width: round(r.width), height: round(r.height) };
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) frame(n, 'scene or its ancestor');
    }
    if (r.width && r.height && covers(r)) frame(el, 'covers the viewport');
    if (clampedClass && hasClass(el, clampedClass) && r.height > 0) {
      let card = el.parentElement;
      while (card && !(card.getAttribute && card.getAttribute('data-station-id'))) card = card.parentElement;
      const s = style(el);
      result.summaries.push({
        id: card ? card.getAttribute('data-station-id') : null,
        clamp: String(s.webkitLineClamp ?? 'none'),
        display: s.display,
        overflowY: s.overflowY,
        height: round(r.height),
        lineHeight: num(s.lineHeight) || round(num(s.fontSize) * 1.2),
        text: normal(plain(el)),
      });
    }
    for (const child of el.childNodes) {
      if (child.nodeType === 1) walk(child);
      else if (child.nodeType === 3 && child.data.trim()) checkText(child, el);
    }
  };
  walk(doc.documentElement);
  return result;
}

/** The measurement as a list of readable problems; empty when the page keeps the fullscreen rule. */
export function fullscreenProblems(m, { summaryLines = SUMMARY_LINES } = {}) {
  const problems = [];
  const { width: W, height: H } = m.viewport;
  const d = m.document;
  if (d.clientWidth < W) problems.push(`a vertical scrollbar takes ${W - d.clientWidth}px of the width`);
  if (d.clientHeight < H) problems.push(`a horizontal scrollbar takes ${H - d.clientHeight}px of the height`);
  if (d.scrollWidth > d.clientWidth) problems.push(`the document scrolls sideways: ${d.scrollWidth}px wide in ${d.clientWidth}px`);
  if (d.scrollHeight > d.clientHeight) problems.push(`the document scrolls down: ${d.scrollHeight}px tall in ${d.clientHeight}px`);
  if (!m.scene) problems.push('no scene element');
  else {
    const s = m.scene;
    const off = Math.max(Math.abs(s.x), Math.abs(s.y), Math.abs(s.width - W), Math.abs(s.height - H));
    if (off > 0.5) problems.push(`the scene is ${s.width}x${s.height} at (${s.x}, ${s.y}), not the whole ${W}x${H} viewport`);
  }
  for (const f of m.framed) problems.push(`${f.box} draws a frame (${f.edges.join(', ')}); it ${f.why}`);
  for (const c of m.clipped) {
    problems.push(c.kind === 'spill'
      ? `text runs out of ${c.box} (${c.axis}): "${c.text}"`
      : `text is cut by ${c.box} (${c.axis}): "${c.text}"`);
  }
  if (m.clippedTotal > m.clipped.length) problems.push(`... and ${m.clippedTotal - m.clipped.length} more cut texts`);
  // The clamp is what limits the lines: a line holding a tall formula is taller than the line height, so the box height
  // does not count lines reliably. A line clamp works only on a -webkit-box, and hides the rest only with hidden overflow.
  for (const s of m.summaries) {
    if (!s.text) problems.push(`the summary of ${s.id} has no text`);
    const clamp = Number(s.clamp);
    // Chromium 148+ computes a line-clamped `display: -webkit-box` as `flow-root` (the standard line-clamp), so both count.
    const clamped = /^(-webkit-(inline-)?box|flow-root)$/.test(s.display) && /^(hidden|clip)$/.test(s.overflowY);
    if (!clamped || !Number.isInteger(clamp) || clamp < 1) problems.push(`the summary of ${s.id} is not clamped (line clamp ${s.clamp}, display ${s.display}, overflow ${s.overflowY})`);
    else if (clamp > summaryLines) problems.push(`the summary of ${s.id} may show ${clamp} lines (at most ${summaryLines})`);
  }
  return problems;
}

/**
 * A pattern that matches an accessible name containing `text`, whatever the white space between its characters:
 * the accessible name joins MathML tokens with spaces that the plain text does not have (and the other way round).
 * Invisible MathML operators (function application, invisible times, zero-width space) may stand on either side.
 */
export function summaryNamePattern(text) {
  const gap = '[\\s\\u200b\\u2061-\\u2064]*';
  const chars = [...text.replace(/[\s​⁡-⁤]+/g, '')].map((c) => c.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'));
  return new RegExp(chars.join(gap), 'u');
}

/**
 * Records the Earth's camera angle each time the globe draws (an init script: call before the page loads).
 * The 2D Earth painter (src/app/globe.tsx, `paint`) clears its canvas and then takes `Math.cos(camera)` and
 * `Math.sin(camera)` first, with camera = (-18° + 1.6°/s · time) + yaw. The probe notes the first cos and sin
 * arguments after a clear of a canvas inside `selector`, and keeps a sample only when the two agree: a renderer that
 * draws differently yields no samples, so the spec fails loudly instead of reading an unrelated angle. It returns the
 * real values unchanged and never moves the camera itself. Samples land in `window.__earthCamera` as
 * `{ angle, at }` (`at` is the page's performance.now()).
 */
export function installEarthCameraProbe(selector, win = globalThis) {
  const samples = (win.__earthCamera = []);
  const proto = win.CanvasRenderingContext2D && win.CanvasRenderingContext2D.prototype;
  if (!proto) return;
  const clearRect = proto.clearRect;
  const { cos, sin } = win.Math;
  let pending = null;
  proto.clearRect = function (...args) {
    const canvas = this.canvas;
    if (canvas && typeof canvas.closest === 'function' && canvas.closest(selector)) pending = {};
    return clearRect.apply(this, args);
  };
  const settle = () => {
    if (!pending || pending.cos === undefined || pending.sin === undefined) return;
    if (pending.cos === pending.sin) {
      samples.push({ angle: pending.cos, at: win.performance.now() });
      if (samples.length > 600) samples.shift();
    }
    pending = null;
  };
  win.Math.cos = function (x) {
    if (pending && pending.cos === undefined) {
      pending.cos = x;
      settle();
    }
    return cos(x);
  };
  win.Math.sin = function (x) {
    if (pending && pending.sin === undefined) {
      pending.sin = x;
      settle();
    }
    return sin(x);
  };
}
