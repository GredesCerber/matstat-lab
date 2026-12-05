# Scientist portraits (Scientific Archive)

Historical portraits of the scientists in `web/src/app/content/lectures/scientists.json`, prepared as records of the
lab's own archive. They replace the earlier ASCII-portrait slots (#98).

Per scientist, two files:

- `<slug>.webp`: 480 × 600 (4:5), black and white, local contrast, a vignette that sinks into the dark scene.
- `<slug>.dither.png`: 160 × 200, one bit per pixel (ordered 4 × 4 Bayer dither). The reveal starts from it.

The roster entry's `portrait` field records the source: `kind`, `author`, `date`, `license` and the `source` page
(Wikimedia Commons). The plate shows author, date and licence, linked to the source, which is the attribution the
CC BY-SA files need. The edited images are shared under the same licence as their originals.

To add or redo a portrait: put the original into a folder, add its crop to `design/archive-portraits/crops.json`
(face centre `cx`, `cy` and face width `fw` in source pixels) and run
`python3 design/archive-portraits/process.py <originals> web/public/portraits design/archive-portraits/crops.json`.
Then add the `portrait` record to the roster. `npm test` checks that every record has its two files and a free licence.

No free image was found in open archives for Aleksandr Khinchin and Jarl Waldemar Lindeberg; their plates show a
labelled empty record until one is found.
