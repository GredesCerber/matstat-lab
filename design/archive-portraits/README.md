# Scientist portraits: Scientific Archive / Digital Memory

Owner's direction (punyzxc, 2026-12-05). This **replaces the ASCII-portrait concept** (#98, `web/public/portraits/*.txt`).
Other ASCII elements of the project stay.

![Visual directions](references/visual-directions.png)

## The four directions on the board

| Direction | What it means for Statum Lab |
|---|---|
| **Archival Portrait** | Real historical photos, paintings and engravings, high-contrast black and white, dissolving softly into the dark background. |
| **Glitch Reveal** | A digital reconstruction on entry: horizontal slices settle into the clean portrait. Short, never looping. |
| **Dither Transition** | A dot texture that resolves into the full portrait: a nod to the old ASCII look. |
| **Scientific Archive** | Minimal technical framing: hairlines, corner marks, catalogue codes, the Scientific Instrument UI. |

## The brief (summary of the owner's message)

- Find reliable historical images of **every scientist named in the 12 lectures** (Wikimedia Commons and other open archives, suitable licences).
- One black-and-white style: strong contrast, light grain, delicate texture, soft dissolve into the dark background. B/W palette with a minimal yellow accent.
- The portrait must feel like part of the scientific interface, not a picture pasted into an e-textbook. Rethink how scientists are presented, not just swap ASCII for photos.
- Reveal when a lecture opens or a section changes: choose the best mix of glitch / scanline / reconstruction / dither / mask reveal / subtle cursor parallax. Expensive, considered, cinematic; never a cheap template glitch.
- After the reveal the portrait is **stable**: no constant distortion, no flashes, no infinite loops. Name, years and contribution may appear in a careful sequence.
- Technical: reuse the existing scientist registry (`web/src/app/content/lectures/scientists.json`) and lecture architecture; **one reusable portrait component**; optimised local images, mostly WebP, with source and licence recorded; Motion, CSS and SVG only (no heavy libraries); reduced motion, responsive, no layout shift while images load, fine on weak laptops.
- Check the result in a real browser and polish it.
