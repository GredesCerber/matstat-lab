"""Archive portraits: crop to 4:5 around the face, black and white, local contrast, vignette, WebP + dithered twin."""
import json, sys, os
import numpy as np, cv2
from PIL import Image, ImageFilter
RAW, OUT = sys.argv[1], sys.argv[2]
crops = json.load(open(sys.argv[3]))  # slug -> {file, cx, cy, fw} in source pixels: face centre and face width
W, H = 480, 600
BAYER = (1/17) * np.array([[1,9,3,11],[13,5,15,7],[4,12,2,10],[16,8,14,6]])
os.makedirs(OUT, exist_ok=True)
for slug, c in crops.items():
    im = Image.open(os.path.join(RAW, c['file'])).convert('RGB')
    iw, ih = im.size
    cw = c['fw'] * c.get('zoom', 2.7); ch = cw * 1.25
    if cw > iw: cw = iw; ch = cw * 1.25
    if ch > ih: ch = ih; cw = ch / 1.25
    x0 = min(max(c['cx'] - cw / 2, 0), iw - cw); y0 = min(max(c['cy'] - ch * c.get('eye', 0.4), 0), ih - ch)
    im = im.crop((round(x0), round(y0), round(x0 + cw), round(y0 + ch))).resize((W, H), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255
    g = 0.30 * a[..., 0] + 0.59 * a[..., 1] + 0.11 * a[..., 2]
    lo, hi = np.percentile(g, 0.6), np.percentile(g, 99.6)
    g = np.clip((g - lo) / max(hi - lo, 1e-3), 0, 1)
    g8 = (g * 255).astype(np.uint8)
    g8 = cv2.createCLAHE(clipLimit=c.get('clahe', 1.8), tileGridSize=(6, 6)).apply(g8)
    g = g8.astype(np.float32) / 255
    g = g ** c.get('gamma', 1.12)
    g = g * g * (3 - 2 * g) * 0.35 + g * 0.65  # a gentle S-curve
    # vignette: the light falls on the face, the edges sink into the dark of the scene
    fx, fy = (c['cx'] - x0) / cw, (c['cy'] - y0) / ch
    yy, xx = np.mgrid[0:H, 0:W]
    r = c.get('r', 1.0)
    d = np.sqrt(((xx / W - fx) / (0.62 * r)) ** 2 + ((yy / H - fy - 0.12) / (0.78 * r)) ** 2)
    v = np.clip(1.15 - d, 0, 1) ** 1.4
    g = g * (c.get('floor', 0.12) + (1 - c.get('floor', 0.12)) * np.clip(v * 1.25, 0, 1))
    out = Image.fromarray((np.clip(g, 0, 1) * 255).astype(np.uint8), 'L').filter(ImageFilter.UnsharpMask(1.2, 60, 2))
    out.save(os.path.join(OUT, f'{slug}.webp'), 'WEBP', quality=int(sys.argv[4]) if len(sys.argv)>4 else 62, method=6)
    # dithered twin: ordered 4x4 Bayer at a third of the size, one bit per pixel
    s = np.asarray(out.resize((160, 200), Image.BILINEAR)).astype(np.float32) / 255
    t = np.tile(BAYER, (50, 40))
    bits = (s ** 0.9 > t).astype(np.uint8) * 255
    Image.fromarray(bits, 'L').convert('1').save(os.path.join(OUT, f'{slug}.dither.png'), optimize=True)
    print(slug, os.path.getsize(os.path.join(OUT, f'{slug}.webp')), os.path.getsize(os.path.join(OUT, f'{slug}.dither.png')))
