# WatchPocket house style

Set by the logo Sam chose on 2026-12-18 (watch-pocket-22, direction "e": a watch resting in a W). Every icon and
piece of clipart follows it, so the site's art reads as one set.

## The logo

`public/favicon.svg` and the `.emblem` in `src/layouts/Base.astro`: on a 24 × 24 grid, a sharp W whose middle apex is
lowered to about two-thirds height, with a round watch (circle r 3.25, pendant and crown bar) resting in the notch.
The wordmark is that symbol beside "WatchPocket" in live Georgia text, not outlines, so no font is redistributed.

## Rules for icons

- **Grid and stroke:** 24 × 24 `viewBox`, a 2-unit monoline stroke, round caps and round joins, no fills except a
  small solid dot where a shape is too small to stroke. Points on whole units where possible.
- **Vocabulary:** "one angular holder, one round subject". Straight diagonals and verticals frame; watches,
  movements, crowns and dials stay circles. Don't repeat the W itself: holders are a V cradle, a chevron, a bracket
  or a box, so a row of icons doesn't read as a row of logos.
- **Watch cue:** a watch is a circle with a short pendant and crown bar on top, as in the logo. A smartwatch is a
  rounded rectangle (2-unit radius) with the same crown bar at its right edge.
- **Color:** `currentColor` only, so art takes the text color (the site is dark only since 2026-12-18). The accent (`var(--accent)`) is for
  at most one small element, and only when it carries meaning.
- **Size:** design at 16 px first; it must read at 16 and 24 px. Check with
  `node scripts/design/render-svg.mjs <out.png> <files…>`.
- **Restraint:** no clock faces with numerals, no gradients, no shadows, no lettering inside icons.
