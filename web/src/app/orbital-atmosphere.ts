type Scene = { x: number; y: number; radius: number; width: number; height: number; time: number; dpr: number };
type Point = { x: number; y: number; depth: number };

const turn = Math.PI * 2;
const craft = [
  {
    phase: 3.25,
    rate: 0.12,
    tilt: -0.58,
    depth: 0.91,
    orbit: 1.17,
    art: [' .---. +-+ .---. ', ' |:|:|=[*]=|:|:| ', ' *---* +-+ *---* ', '        |        '],
  },
  {
    phase: 0.76,
    rate: -0.088,
    tilt: 0.65,
    depth: 0.83,
    orbit: 1.16,
    art: ['   .-.   ', '  ( @ )  ', '   \\|/   ', '  -[#]-  ', '   / \\   '],
  },
  {
    phase: 0.32,
    rate: 0.103,
    tilt: -1.19,
    depth: 0.92,
    orbit: 1.19,
    art: ['    /\\    ', ' .-/[]\\-. ', ' <==##==> ', "   '||'   "],
  },
] as const;

const stars = Array.from({ length: 319 }, (_, i) => {
  const x = ((i * 187 + 197) % 659) / 659;
  const y = ((i * i * 103 + i * 83 + 53) % 653) / 653;
  return { x, y, phase: (i * 2.399) % turn, bright: i % 9 === 0, cross: i % 23 === 0 };
});
function cross(ctx: CanvasRenderingContext2D, x: number, y: number, length: number) {
  ctx.beginPath();
  ctx.moveTo(x - length, y);
  ctx.lineTo(x + length, y);
  ctx.moveTo(x, y - length);
  ctx.lineTo(x, y + length);
  ctx.stroke();
}
export function drawStars(ctx: CanvasRenderingContext2D, s: Scene) {
  const { width, height, time } = s;
  ctx.save();
  ctx.fillStyle = '#eaeaea';
  ctx.strokeStyle = '#e1e1e1';
  ctx.lineWidth = 0.65;
  for (const star of stars) {
    const x = star.x * width,
      y = star.y * height;
    const shimmer = 0.5 + 0.5 * Math.sin(star.phase + time * 0.71);
    ctx.globalAlpha = star.bright ? 0.2 + shimmer * 0.48 : 0.12 + shimmer * 0.22;
    const size = star.bright ? 1.45 : 0.75;
    ctx.fillRect(x - size / 2, y - size / 2, size, size);
    if (star.cross) cross(ctx, x, y, 2.5 + shimmer * 2);
  }
  ctx.restore();
}

function orbitPoint(s: Scene, node: (typeof craft)[number], angle: number): Point {
  const ring = s.radius * node.orbit;
  const horizontal = ring * Math.cos(angle);
  const vertical = ring * Math.sin(angle) * Math.sqrt(1 - node.depth * node.depth);
  const c = Math.cos(node.tilt),
    sin = Math.sin(node.tilt);
  return {
    x: s.x + horizontal * c - vertical * sin,
    y: s.y + horizontal * sin + vertical * c,
    depth: Math.sin(angle),
  };
}

/**
 * A `ctx.font` set on a canvas that is in the page resolves against the document's style, so setting it every frame
 * forces a style recalculation whenever anything else on the page changed (an open station repaints its chart many times
 * a second). The satellites' art never changes: each is drawn once per font,
 * size and pixel ratio into an off-page sprite, and a frame only copies that bitmap.
 */
/** `inner` is a width the drawing needs to place things beside the sprite (the art alone, without the box margin). */
export type Sprite = { image: CanvasImageSource; width: number; height: number; inner: number };
const sprites = new Map<string, Sprite>();
/** More than the scene ever needs at once (two globes of different pixel ratios, a few sizes each): past it, start over. */
const MAX_SPRITES = 48;
function dropSprites() {
  for (const s of sprites.values()) if ('close' in s.image) s.image.close();
  sprites.clear();
}
// A sprite drawn before the web font arrived used the fallback face: draw it again once the fonts have loaded.
if (typeof document !== 'undefined') document.fonts?.addEventListener?.('loadingdone', dropSprites);
export function sprite(
  key: string,
  dpr: number,
  measure: (ctx: CanvasRenderingContext2D) => { width: number; height: number; inner?: number },
  draw: (ctx: CanvasRenderingContext2D) => void,
): Sprite {
  // Each canvas has its own pixel ratio (it is capped in pixels, so it changes with the canvas's size): the ratio is part of
  // the key, so two globes on one page share the cache instead of evicting each other's bitmaps every frame.
  const id = dpr + '|' + key;
  const hit = sprites.get(id);
  if (hit) return hit;
  if (sprites.size >= MAX_SPRITES) dropSprites();
  const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const { width, height, inner = width } = measure(ctx);
  canvas.width = Math.max(1, Math.ceil(width * dpr));
  canvas.height = Math.max(1, Math.ceil(height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw(ctx);
  // An ImageBitmap is immutable, so it is uploaded once instead of on every copy.
  const image = canvas instanceof HTMLCanvasElement ? canvas : canvas.transferToImageBitmap();
  const made = { image, width: canvas.width / dpr, height: canvas.height / dpr, inner };
  sprites.set(id, made);
  return made;
}

/** One satellite's art in its dark box (2 px margin left and right, 1 px above). No call sign is drawn. */
function craftSprite(node: (typeof craft)[number], font: number, dpr: number) {
  const spacing = font * 0.99;
  const face = '500 ' + font + 'px "IBM Plex Mono", monospace';
  const artHeight = node.art.length * spacing;
  let artWidth = 0;
  return sprite(
    `craft|${node.art.join('|')}|${font}`,
    dpr,
    (ctx) => {
      ctx.font = face;
      artWidth = ctx.measureText(node.art[0]).width;
      return { width: artWidth + 4, height: artHeight + 2, inner: artWidth };
    },
    (ctx) => {
      ctx.font = face;
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#090909c7';
      ctx.fillRect(0, 0, artWidth + 4, artHeight + 2);
      ctx.fillStyle = '#e6e6e6';
      node.art.forEach((row, i) => ctx.fillText(row, 2, 1 + i * spacing));
    },
  );
}

/** An orbit's half ellipse depends on the plate (centre and radius), not on the time: built once per plate, then only stroked. */
type OrbitPath = { x: number; y: number; radius: number; path: Path2D };
const orbitPaths = new Map<string, OrbitPath>();
const FRONT_DASH = [17, 4, 2, 4], BACK_DASH = [2, 5], NO_DASH: number[] = [];
function orbitPath(scene: Scene, node: (typeof craft)[number], front: boolean): Path2D | null {
  if (typeof Path2D === 'undefined') return null;
  const key = node.art[0] + (front ? 'f' : 'b');
  const hit = orbitPaths.get(key);
  if (hit && hit.x === scene.x && hit.y === scene.y && hit.radius === scene.radius) return hit.path;
  const path = new Path2D();
  for (let i = 0; i <= 48; i++) {
    const p = orbitPoint(scene, node, (front ? 0 : Math.PI) + (i / 48) * Math.PI);
    if (i === 0) path.moveTo(p.x, p.y);
    else path.lineTo(p.x, p.y);
  }
  orbitPaths.set(key, { x: scene.x, y: scene.y, radius: scene.radius, path });
  return path;
}

export function drawSatellites(ctx: CanvasRenderingContext2D, scene: Scene, front: boolean) {
  const { radius, width, height, time, dpr } = scene;
  const snap = (v: number) => Math.round(v * dpr) / dpr;
  ctx.save();
  for (const node of craft) {
    const phase = node.phase + time * node.rate;
    const spacecraft = orbitPoint(scene, node, phase);
    const orbit = orbitPath(scene, node, front);
    if (!orbit) {
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const p = orbitPoint(scene, node, (front ? 0 : Math.PI) + (i / 48) * Math.PI);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
    }
    ctx.strokeStyle = front ? '#bfbfbf63' : '#a0a0a04c';
    ctx.lineWidth = 0.62;
    ctx.setLineDash(front ? FRONT_DASH : BACK_DASH);
    if (orbit) ctx.stroke(orbit);
    else ctx.stroke();
    ctx.setLineDash(NO_DASH);

    if (spacecraft.depth >= 0 !== front) continue;
    ctx.fillStyle = '#ededed';
    for (let i = 7; i > 0; i--) {
      const trail = orbitPoint(scene, node, phase - Math.sign(node.rate) * i * 0.028);
      if (trail.depth >= 0 !== front) continue;
      ctx.globalAlpha = (8 - i) / 15;
      ctx.fillRect(trail.x, trail.y, 1.25, 1.25);
    }
    ctx.globalAlpha = 1;
    const font = radius > 180 ? 9.5 : 6.8;
    const art = craftSprite(node, font, dpr);
    const artWidth = art.inner,
      artHeight = node.art.length * font * 0.99;
    const x = snap(Math.max(3, Math.min(width - artWidth - 4, spacecraft.x - artWidth / 2)));
    const y = snap(Math.max(3, Math.min(height - artHeight - 14, spacecraft.y - artHeight / 2)));
    ctx.drawImage(art.image, x - 2, y - 1, art.width, art.height);
    ctx.fillStyle = '#f6f6f6';
    const lamp = 0.55 + 0.45 * Math.sin(time * 2 + node.phase);
    ctx.globalAlpha = 0.36 + lamp * 0.64;
    const lightX = x + artWidth + 3,
      lightY = y + 3;
    ctx.fillRect(lightX, lightY, 2, 2);
    if (radius > 148 && lamp > 0.78) {
      ctx.strokeStyle = '#e1e1e1';
      ctx.lineWidth = 0.5;
      ctx.globalAlpha = lamp * 0.5;
      cross(ctx, lightX + 1, lightY + 1, 4);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
