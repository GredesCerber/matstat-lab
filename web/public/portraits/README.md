# Scientist portraits

The lecture cards prefer the monochrome WebP named in each scientist's record in
`web/src/app/content/lectures/scientists.json`. The record gives the artist or
photographer, date, source, and licence. For CC BY-SA images, the WebP adaptation
is distributed under the same licence listed in that record.

The new archive files use 480 × 600 grayscale WebP. Keep the subject's face in
the crop and record any edits. See `archive-gaps.json` for slots that still need
source or rights verification.

## ASCII is retired

The lectures no longer create, fetch or show ASCII portraits. A person without a verified, reusable
likeness gets a named placeholder (initials, name, years, contribution), never a generated face.
Old `<slug>.txt` files stay only as frozen history; the site does not request them.

The slot keeps its historical box of 40 columns × 20 lines, so cards and layout do not change.
Each portrait is a button that opens an enlarged viewer (name, medium, source, licence; zoom 2x with
native scrolling). The image appears with one brief signal reveal (about 0.26 s, off for reduced motion).
To add a portrait: put a 480 x 600 grayscale WebP here and add its `portrait` record (author, date, source,
licence, edits) to `scientists.json`; then remove the slug from `archive-gaps.json`.
