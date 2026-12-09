# Scientist portraits

The lecture cards prefer the monochrome WebP named in each scientist's record in
`web/src/app/content/lectures/scientists.json`. The record gives the artist or
photographer, date, source, and licence. For CC BY-SA images, the WebP adaptation
is distributed under the same licence listed in that record.

The new archive files use 480 × 600 grayscale WebP. Keep the subject's face in
the crop and record any edits. See `archive-gaps.json` for slots that still need
source or rights verification.

## ASCII fallback

One plain-text file per scientist: `<slug>.txt`, slugs from `web/src/app/content/lectures/scientists.json`.
An empty file shows a labelled placeholder (name, years, one-line contribution).

Slot size: **40 columns × 20 lines** at full size, UTF-8, monospace characters only (a tab counts as 4 spaces).
Larger art is not clipped or wrapped: the whole picture is scaled down to fit the slot, so keep it near 40 × 20
for the crispest result. Paste the art into the file; nothing else to change. On the scene it types itself in
with a short sweep (shown at once for visitors who prefer reduced motion).
