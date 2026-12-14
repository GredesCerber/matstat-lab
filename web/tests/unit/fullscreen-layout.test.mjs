import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FULLSCREEN_VIEWPORTS,
  LAYOUT_OPTIONS,
  fullscreenProblems,
  installEarthCameraProbe,
  measureFullscreen,
  summaryNamePattern,
} from '../e2e/support/fullscreen-layout.mjs';

// #95: the fullscreen detector runs in the browser (tests/e2e/fullscreen-visual.spec.mjs); here it reads a small fake
// window: elements with a computed style and a box, and text nodes with their glyph boxes.
const W = 1366;
const H = 768;
const DEFAULTS = {
  display: 'block', visibility: 'visible', opacity: '1', position: 'static', overflowX: 'visible', overflowY: 'visible',
  borderTopWidth: '0px', borderRightWidth: '0px', borderBottomWidth: '0px', borderLeftWidth: '0px',
  borderTopStyle: 'none', borderRightStyle: 'none', borderBottomStyle: 'none', borderLeftStyle: 'none',
  borderTopColor: 'rgb(0, 0, 0)', borderRightColor: 'rgb(0, 0, 0)', borderBottomColor: 'rgb(0, 0, 0)', borderLeftColor: 'rgb(0, 0, 0)',
  outlineStyle: 'none', outlineWidth: '0px', outlineColor: 'rgb(0, 0, 0)', clip: 'auto', clipPath: 'none', transform: 'none',
  filter: 'none', perspective: 'none', contain: 'none', backgroundColor: 'rgba(0, 0, 0, 0)', lineHeight: '16px',
  fontSize: '12px', webkitLineClamp: 'none', content: 'none',
};
const box = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
const border = (color = 'rgb(80, 80, 80)') => ({
  borderTopWidth: '1px', borderRightWidth: '1px', borderBottomWidth: '1px', borderLeftWidth: '1px',
  borderTopStyle: 'solid', borderRightStyle: 'solid', borderBottomStyle: 'solid', borderLeftStyle: 'solid',
  borderTopColor: color, borderRightColor: color, borderBottomColor: color, borderLeftColor: color,
});

function el(tag, { cls, attrs = {}, style = {}, rect = box(0, 0, 0, 0), pseudo = {} } = {}, children = []) {
  const all = { ...attrs, ...(cls ? { class: cls } : {}) };
  const node = {
    nodeType: 1, localName: tag, id: all.id ?? '', parentElement: null, childNodes: children, _style: style, _pseudo: pseudo,
    getAttribute: (name) => (name in all ? String(all[name]) : null),
    hasAttribute: (name) => name in all,
    getBoundingClientRect: () => rect,
  };
  for (const child of children) child.parentElement = node;
  return node;
}
const text = (data, ...rects) => ({ nodeType: 3, data, _rects: rects, parentElement: null });

function fakeWindow(body, { scroll = {}, width = W, height = H } = {}) {
  const html = el('html', { rect: box(0, 0, width, height) }, [body]);
  const visibility = (node) => {
    for (let n = node; n; n = n.parentElement) if (n._style.visibility) return n._style.visibility;
    return 'visible';
  };
  return {
    innerWidth: width,
    innerHeight: height,
    document: {
      documentElement: html,
      scrollingElement: { scrollWidth: width, scrollHeight: height, clientWidth: width, clientHeight: height, ...scroll },
      createRange: () => {
        let target = null;
        return { selectNodeContents: (n) => { target = n; }, getClientRects: () => target._rects };
      },
    },
    getComputedStyle: (node, pseudo) => (pseudo
      ? { ...DEFAULTS, ...(node._pseudo[pseudo] ?? {}) }
      : { ...DEFAULTS, ...node._style, visibility: visibility(node) }),
  };
}
const scene = (children = [], extra = {}) => el('div', { cls: 'orbital-field', rect: box(0, 0, W, H), style: { position: 'fixed' }, ...extra }, children);
const measure = (body, opts) => measureFullscreen(LAYOUT_OPTIONS, fakeWindow(body, opts));

test('the three fullscreen sizes are those of #95', () => {
  assert.deepEqual(FULLSCREEN_VIEWPORTS.map((v) => `${v.width}x${v.height}`), ['1366x768', '1920x1080', '3840x2160']);
});

test('a full-bleed scene with text that fits has no problems', () => {
  const body = el('body', { rect: box(0, 0, W, H) }, [scene([
    el('h1', { rect: box(40, 80, 600, 40) }, [text('Orbital laboratory', box(40, 84, 300, 32))]),
  ])]);
  const m = measure(body);
  assert.deepEqual(m.scene, { x: 0, y: 0, width: W, height: H });
  assert.deepEqual(fullscreenProblems(m), []);
});

test('scrollbars, a scrolling document and a scene smaller than the viewport are problems', () => {
  const small = el('body', { rect: box(0, 0, W, H) }, [scene([], { rect: box(20, 20, W - 40, H - 40) })]);
  const problems = fullscreenProblems(measure(small, { scroll: { clientWidth: W - 15, scrollHeight: H + 200 } }));
  assert.ok(problems.some((p) => /vertical scrollbar takes 15px/.test(p)), problems.join('\n'));
  assert.ok(problems.some((p) => /scrolls down/.test(p)));
  assert.ok(problems.some((p) => /not the whole 1366x768 viewport/.test(p)));
  assert.deepEqual(fullscreenProblems(measure(el('body', { rect: box(0, 0, W, H) }))), ['no scene element']);
});

test('a border or outline around the scene is a frame; a bordered dock inside the viewport is not', () => {
  const framedScene = el('body', { rect: box(0, 0, W, H) }, [scene([], { style: { position: 'fixed', ...border() } })]);
  assert.deepEqual(measure(framedScene).framed.map((f) => f.box), ['div.orbital-field']);
  const overlay = el('div', { cls: 'chrome', rect: box(4, 4, W - 8, H - 8), style: { outlineStyle: 'solid', outlineWidth: '2px', outlineColor: '#fff' } });
  const pseudo = el('div', { cls: 'veil', rect: box(0, 0, W, H), pseudo: { '::after': { content: '""', ...border() } } });
  const dock = el('section', { cls: 'scene-dock', rect: box(56, 70, W - 112, H - 128), style: border() });
  const m = measure(el('body', { rect: box(0, 0, W, H) }, [scene(), overlay, pseudo, dock]));
  assert.deepEqual(m.framed.map((f) => f.box), ['div.chrome', 'div.veil::after']);
  assert.ok(fullscreenProblems(m).every((p) => /draws a frame/.test(p)));
  // A transparent border draws nothing.
  const clear = el('body', { rect: box(0, 0, W, H) }, [scene([], { style: { position: 'fixed', ...border('rgba(0, 0, 0, 0)') } })]);
  assert.deepEqual(measure(clear).framed, []);
});

test('text cut by a hidden-overflow box is clipped; the same text in a scroll container is reachable', () => {
  const cut = el('div', { cls: 'label', rect: box(100, 100, 40, 20), style: { overflowX: 'hidden', overflowY: 'hidden' } }, [
    text('THIS TEXT IS LOST', box(100, 102, 120, 16)),
  ]);
  const scroller = el('div', { cls: 'scene-dock-body', rect: box(300, 100, 200, 100), style: { overflowX: 'hidden', overflowY: 'auto' } }, [
    el('p', { rect: box(300, 100, 200, 400) }, [text('RECOVERABLE TEXT', box(300, 380, 150, 16))]),
  ]);
  const svgText = el('svg', { rect: box(600, 100, 40, 20), style: { overflowX: 'hidden', overflowY: 'hidden' } }, [
    el('text', { rect: box(600, 104, 130, 14) }, [text('SVG TEXT IS LOST', box(600, 104, 130, 14))]),
  ]);
  const m = measure(el('body', { rect: box(0, 0, W, H) }, [scene([cut, scroller, svgText])]));
  assert.deepEqual(m.clipped.map((c) => [c.text, c.box, c.axis]), [
    ['THIS TEXT IS LOST', 'div.label', 'x'],
    ['SVG TEXT IS LOST', 'svg', 'x'],
  ]);
  assert.equal(fullscreenProblems(m).filter((p) => /is cut by/.test(p)).length, 2);
});

test('a placed element escapes hidden overflow that is not its containing block', () => {
  const tag = () => el('span', { cls: 'tip', rect: box(100, 60, 160, 16), style: { position: 'absolute' } }, [text('A TOOLTIP', box(100, 60, 160, 16))]);
  const loose = el('div', { cls: 'cell', rect: box(100, 100, 40, 20), style: { overflowX: 'hidden', overflowY: 'hidden' } }, [tag()]);
  assert.deepEqual(measure(el('body', { rect: box(0, 0, W, H) }, [scene([loose])])).clipped, []);
  const held = el('div', { cls: 'cell', rect: box(100, 100, 40, 20), style: { position: 'relative', overflowX: 'hidden', overflowY: 'hidden' } }, [tag()]);
  assert.deepEqual(measure(el('body', { rect: box(0, 0, W, H) }, [scene([held])])).clipped.map((c) => c.box), ['div.cell']);
  const fixed = el('div', { cls: 'cell', rect: box(100, 100, 40, 20), style: { position: 'relative', overflowX: 'hidden', overflowY: 'hidden' } }, [
    el('span', { cls: 'hud', rect: box(100, 60, 160, 16), style: { position: 'fixed' } }, [text('A HUD LABEL', box(100, 60, 160, 16))]),
  ]);
  assert.deepEqual(measure(el('body', { rect: box(0, 0, W, H) }, [scene([fixed])])).clipped, []);
});

test('text across a viewport edge is cut; text wholly off screen, decorative or hidden is not checked', () => {
  const edge = el('p', { cls: 'hud', rect: box(W - 50, 300, 120, 16), style: { position: 'fixed' } }, [text('RUNS OFF THE EDGE', box(W - 50, 300, 120, 16))]);
  const skip = el('a', { cls: 'skip', rect: box(14, -60, 140, 40), style: { position: 'fixed' } }, [text('Skip to stations', box(24, -50, 120, 16))]);
  const decor = el('div', { cls: 'beacons', attrs: { 'aria-hidden': 'true' }, rect: box(-10, 10, 30, 20) }, [text('+', box(-6, 10, 12, 16))]);
  const sr = el('span', { cls: 'sr-only', rect: box(0, 0, 1, 1), style: { position: 'absolute', overflowX: 'hidden', overflowY: 'hidden', clip: 'rect(0px, 0px, 0px, 0px)' } }, [
    text('Demonstration available.', box(0, 0, 160, 16)),
  ]);
  const inert = el('header', { attrs: { inert: '' }, rect: box(0, 0, 30, 20), style: { overflowX: 'hidden' } }, [text('BEHIND THE DOCK', box(0, 0, 200, 16))]);
  const faded = el('p', { rect: box(0, 0, 30, 20), style: { overflowX: 'hidden', opacity: '0' } }, [text('FADED OUT', box(0, 0, 200, 16))]);
  const m = measure(el('body', { rect: box(0, 0, W, H) }, [scene([edge, skip, decor, sr, inert, faded])]));
  assert.deepEqual(m.clipped.map((c) => [c.text, c.box]), [['RUNS OFF THE EDGE', 'viewport']]);
});

test('text that runs out of a visible button spills; an inline link may wrap freely', () => {
  const button = el('button', { rect: box(100, 100, 60, 24), style: { display: 'inline-flex', backgroundColor: 'rgb(20, 20, 20)' } }, [
    text('A VERY LONG LABEL', box(104, 104, 120, 16)),
  ]);
  const link = el('a', { rect: box(300, 100, 60, 32), style: { display: 'inline' } }, [text('wrapping link text', box(300, 100, 60, 16), box(250, 116, 80, 16))]);
  const m = measure(el('body', { rect: box(0, 0, W, H) }, [scene([button, link])]));
  assert.deepEqual(m.clipped.map((c) => [c.kind, c.box, c.text]), [['spill', 'button', 'A VERY LONG LABEL']]);
  assert.match(fullscreenProblems(m)[0], /runs out of button/);
});

test('a clamped home-card summary is not clipped text: its clamp and full plain text are reported', () => {
  const summary = (lines, clamp, display) => el('span', {
    cls: 'station-card-summary', rect: box(20, 200, 180, lines * 16.56),
    style: { display, overflowX: 'hidden', overflowY: 'hidden', webkitLineClamp: clamp, lineHeight: '16.56px' },
  }, [
    text('Every outcome ', box(20, 200, 90, 16)),
    el('span', { cls: 'katex' }, [
      el('span', { cls: 'katex-mathml' }, [el('math', {}, [el('semantics', {}, [
        el('mi', {}, [text('Ω', box(0, 0, 0, 0))]),
        el('annotation', {}, [text('\\Omega', box(0, 0, 0, 0))]),
      ])])]),
      el('span', { cls: 'katex-html', attrs: { 'aria-hidden': 'true' } }, [text('Ω', box(110, 200, 10, 16))]),
    ]),
    text(' as an object: pick A and B, and read the probability far below the fold.', box(120, 200, 80, 16), box(20, 216, 180, 16), box(20, 232, 180, 16)),
  ]);
  const card = (id, lines, clamp, display = '-webkit-box') => el('a', {
    cls: 'orbit-preview station-card', attrs: { 'data-station-id': id }, rect: box(20, 180, 200, 120),
  }, [summary(lines, clamp, display)]);
  const m = measure(el('body', { rect: box(0, 0, W, H) }, [scene([
    card('events', 2, '2'), card('urn', 3, 'none'), card('fit', 3, '3'), card('sample', 3, '2', 'block'), card('modern', 2, '2', 'flow-root'),
  ])]));
  assert.deepEqual(m.clipped, []);
  assert.deepEqual(m.summaries[0], {
    id: 'events', clamp: '2', display: '-webkit-box', overflowY: 'hidden', height: 33.12, lineHeight: 16.56,
    text: 'Every outcome Ω as an object: pick A and B, and read the probability far below the fold.',
  });
  assert.deepEqual(fullscreenProblems(m), [
    'the summary of urn is not clamped (line clamp none, display -webkit-box, overflow hidden)',
    'the summary of fit may show 3 lines (at most 2)',
    'the summary of sample is not clamped (line clamp 2, display block, overflow hidden)',
  ]);
});

test('only the first entries are listed, with a count of the rest', () => {
  const many = Array.from({ length: 45 }, (_, i) => el('div', { rect: box(0, 20 * i, 10, 10), style: { overflowX: 'hidden' } }, [text(`cut ${i}`, box(0, 20 * i, 40, 10))]));
  const m = measure(el('body', { rect: box(0, 0, W, H) }, [scene(many)]));
  assert.equal(m.clipped.length, 40);
  assert.equal(m.clippedTotal, 45);
  assert.equal(fullscreenProblems(m).at(-1), '... and 5 more cut texts');
});

test('the summary pattern matches an accessible name whatever its spacing around formula tokens', () => {
  const pattern = summaryNamePattern('Every outcome Ω as an object: read P = m n.');
  assert.match('Events. Every outcome Ω as an object: read P = m n. Demonstration', pattern);
  assert.match('Every outcome Ω as an object: read P=mn.', pattern);
  assert.match('Every outcome ⁡Ω as an object: read P = m⁢n.', pattern);
  assert.doesNotMatch('Every outcome as an object: read P = m n.', pattern);
  assert.match('Is (a + b)^2 ≥ 0? [yes]', summaryNamePattern('(a + b)^2 ≥ 0? [yes]'));
});

test('the Earth probe notes the camera angle the painter takes after clearing its canvas', () => {
  class Ctx {
    constructor(inside) { this.canvas = { closest: (s) => (inside && s === '.orbital-disc' ? {} : null) }; }
    clearRect() {}
  }
  let now = 0;
  const win = { CanvasRenderingContext2D: Ctx, Math: Object.create(Math), performance: { now: () => now } };
  installEarthCameraProbe('.orbital-disc', win);
  const paint = (ctx, camera) => {
    ctx.clearRect(0, 0, 10, 10);
    const c = win.Math.cos(camera);
    const s = win.Math.sin(camera);
    win.Math.cos(0.3); // later trigonometry of the same frame is not the camera
    return [c, s];
  };
  assert.deepEqual(paint(new Ctx(true), 0.5), [Math.cos(0.5), Math.sin(0.5)]); // values pass through unchanged
  now = 3000;
  paint(new Ctx(true), 0.58);
  paint(new Ctx(false), 9); // another canvas
  // A painter that takes another angle first gives no sample rather than a wrong one.
  const odd = new Ctx(true);
  odd.clearRect();
  win.Math.cos(1);
  win.Math.sin(2);
  assert.deepEqual(win.__earthCamera, [{ angle: 0.5, at: 0 }, { angle: 0.58, at: 3000 }]);
});
