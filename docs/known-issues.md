# Known issues

## Color detection / display is wrong on photos (reported 2026-07-20)

**Symptom** (user screenshot, a face photo traced at "2 colors"): the result and
the per-row swatches come out **warm beige / tan + dark**, when the source is a
near-grayscale photo — the expected palette would be roughly white/gray + black,
not orange/beige. So both the traced colors and the swatch previews look tinted
wrong.

**Where to look**

- `src/lib/quantize.ts` — `medianCutPalette` / `buildBuckets`. The 5-bit coarse
  bucketing + box _mean_ (via `dominantColor` → `bucketAverage`) may be averaging
  a spread of near-gray pixels into a tinted color, or the dominant bucket pick
  is landing on a warm cluster. Check whether a genuinely grayscale image yields
  neutral palette entries.
- `src/steps/TraceStep.tsx` — `computePaletteInfo` samples the baked image to a
  64px canvas via `get2dContext`/`getImageData`. Verify the sampled RGBA isn't
  being color-shifted (e.g. premultiplied-alpha / colorspace conversion on the
  OffscreenCanvas draw) before `medianCutPalette`.
- `src/worker/vtracerTracer.ts` — the actual trace quantizes the 640px preview
  (not the 64px sample); confirm both paths agree and neither introduces a cast.

**Findings (2026-12-01)**

- Hypothesis 1 is ruled out for exact-gray input: `src/lib/quantize.test.ts` feeds
  `medianCutPalette` grayscale ramps (R=G=B per pixel, clean and with noise, at
  N = 2, 3, 4, 6, 8 and 16), and `quantizeRgba` a noisy ramp at N = 2; every color
  has R, G and B within 3. Bucket averages are rounded means, so they can be colors
  not in the input, but on gray input they stay gray. Near-gray input (small
  per-channel differences) is not covered, so a cast from bucketing or the
  dominant-bucket pick on such a photo is not ruled out.
- So a beige/tan result most likely means the pixels reaching quantize are already
  tinted, or the photo is near-gray rather than gray. That points at hypothesis 2
  (canvas `getImageData` / color-space conversion on the `ImageBitmap` draw in
  `computePaletteInfo` and `bitmapToRgba`) or at a source photo that is not truly
  gray (e.g. sepia / warm skin tones). Neither is testable under
  jsdom. Next step: load the reporter's image in a real browser and compare sampled
  pixel values against the source file.
