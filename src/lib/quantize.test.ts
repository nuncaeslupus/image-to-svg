import { describe, expect, it } from "vitest";
import { medianCutPalette, quantizeRgba } from "./quantize";

const MAX_SPREAD = 3;

function spread([r, g, b]: number[]): number {
  return Math.max(r, g, b) - Math.min(r, g, b);
}

function grayRamp(withNoise: boolean): Uint8Array {
  const px = 64 * 64;
  const out = new Uint8Array(px * 4);
  let seed = 12345;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  for (let i = 0; i < px; i++) {
    // A skewed ramp (lots of mid/light grays, a dark tail) like a face photo.
    const v = Math.min(255, Math.round((i / px) ** 0.7 * 255));
    const n = withNoise ? Math.round((rand() - 0.5) * 8) : 0;
    const y = Math.max(0, Math.min(255, v + n));
    out.set([y, y, y, 255], i * 4);
  }
  return out;
}

describe("grayscale palettes stay neutral", () => {
  for (const noise of [false, true]) {
    for (const n of [2, 3, 4, 6, 8, 16]) {
      it(`medianCutPalette n=${n} noise=${noise}`, () => {
        const palette = medianCutPalette(grayRamp(noise), n);
        expect(palette.length).toBeGreaterThan(0);
        for (const c of palette) expect(spread(c)).toBeLessThanOrEqual(MAX_SPREAD);
      });
    }
  }

  it("quantizeRgba output pixels are neutral", () => {
    const out = quantizeRgba(grayRamp(true), 2);
    for (let i = 0; i < out.length; i += 4) {
      expect(spread([out[i], out[i + 1], out[i + 2]])).toBeLessThanOrEqual(MAX_SPREAD);
    }
  });
});
