# Strategy — World's Worst Alarm Clock: Wake the Cat

## Concept
One frozen gag, no caption and no text anywhere in the image: at dawn, a
small red anthropomorphic alarm clock is giving absolutely everything —
hammer raised, trumpet blaring at the cat's ear, cracked bell, sweat
flying, legs braced — while a giant orange cat sleeps blissfully on its
back through all of it. The punchline is physical: one of the cat's front
paws has flopped, in its sleep, right over the clock's bell and muffled
it. The alarm isn't just failing; the cat is unconsciously defeating it.
Escalation props stay minimal so the frame never clutters: a snapped
feather tickler and an overturned cymbal on the floor say "this has been
going on for a while" without competing with the two characters.

## Why the gag reads at thumbnail size
- **Scale contrast:** the cat owns roughly 60% of the frame as one huge
  bright-orange silhouette against the dark navy-teal room; the clock is
  small, red, and frantic on the left. Big-vs-small, calm-vs-panic is
  legible before any detail is.
- **Opposite expressions:** closed curved eyes, tiny smile, blush, and
  sleep bubbles versus bulging panic eyes, angled brows, and a wide-open
  shouting mouth. The emotional contrast carries the joke alone.
- **One clear action line:** the stretched paw crossing the frame to cover
  the bell is the single diagonal the eye follows, and it explains the
  whole story in one glance.
- **Clean composition:** limited palette (navy, teal, plum, orange, red,
  cream, yellow), consistent thick ink outlines, flat shapes, and a pale
  arched sunrise window that frames the cat without adding noise.
- **No text dependence:** the clock face uses marker dots and hands only —
  no numerals, no letters, no sleep symbols — so nothing breaks the
  no-text rule or needs reading.

## Rendering technique
`main.ts` is a dependency-free Node program. It draws into an RGBA pixel
buffer at 2x supersampling (2048x2048) using small analytic helpers —
filled and rotated ellipses, polygons, thick segments, stroked arcs —
each shape scanned over its bounding box, then box-downsamples to
1024x1024 for smooth, non-jaggy edges. The PNG is encoded by hand
(IHDR/IDAT/IEND chunks, a CRC32 table, and `deflateSync` from
`node:zlib`), written to `MAKEFUN_OUTPUT_DIR` or `/output` as
`entry.png`. Everything is deterministic: fixed coordinates and colours,
no randomness, no clock, so every run produces the identical image.

Validation: two runs from a foreign working directory produced byte-identical 1024x1024 PNG output (62,631 bytes).
