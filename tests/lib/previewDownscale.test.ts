import { afterEach, describe, expect, it, vi } from "vitest";
import { bitmapFromPixels, type PixelBuffer } from "../../src/lib/imageEdit";
import {
  DETAILED_MAX_DIMENSION,
  downscalePixels,
  isSimpleArtwork,
  PREVIEW_MAX_DIMENSION,
} from "../../src/lib/previewDownscale";
import { createTraceSource } from "../../src/lib/traceSource";

type Rgba = [number, number, number, number];
const BLACK: Rgba = [0, 0, 0, 255];
const WHITE: Rgba = [255, 255, 255, 255];

function paint(width: number, height: number, at: (x: number, y: number) => Rgba): PixelBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set(at(x, y), (y * width + x) * 4);
  }
  return { width, height, data };
}

/** Deterministic grain, so a surface reads as a photo. */
const grain = (x: number, y: number) => (x * 928371 + y * 123457) % 97;

describe("downscalePixels", () => {
  it("returns an image within the cap unchanged", () => {
    const pixels = paint(8, 4, () => WHITE);
    expect(downscalePixels(pixels, 8)).toBe(pixels);
  });

  it("caps the long edge and keeps the proportions", () => {
    const { width, height } = downscalePixels(
      paint(20, 40, () => WHITE),
      10,
    );
    expect([width, height]).toEqual([5, 10]);
  });

  it("averages a photo, so detail between samples is not dropped", () => {
    // 100 distinct grays: too many to be flat art.
    const pixels = paint(100, 2, (x) => [x, x, x, 255]);
    const { data } = downscalePixels(pixels, 50);
    expect([data[0], data[4], data[196]]).toEqual([0, 2, 98]); // means of 0-1, 2-3, 98-99
  });

  it("does not let transparent pixels tint an average", () => {
    const pixels = paint(200, 1, (x) => (x % 2 ? [255, 0, 0, 0] : [0, 0, x, 255]));
    const { data } = downscalePixels(pixels, 100);
    expect([...data.slice(40, 44)]).toEqual([0, 0, 20, 128]);
  });

  it("invents no color on flat art and takes the majority of each area", () => {
    // A blended gray at the black/white edge would be traced as an extra outline.
    const { data } = downscalePixels(
      paint(30, 3, (x) => (x < 14 ? BLACK : WHITE)),
      10,
    );
    const row = Array.from({ length: 10 }, (_, x) => data[x * 4]);
    expect(row).toEqual([0, 0, 0, 0, 0, 255, 255, 255, 255, 255]);
  });
});

describe("isSimpleArtwork", () => {
  it("accepts a logo with soft edges", () => {
    // Antialiasing gives this hundreds of exact colors, so counting them is not enough.
    const logo = paint(200, 200, (x, y) => {
      const v = Math.max(0, Math.min(255, (Math.hypot(x - 100, y - 100) - 60) * 128));
      return [v, v, 255, 255];
    });
    expect(isSimpleArtwork(logo)).toBe(true);
  });

  it("rejects photos, also gray ones with few tones", () => {
    const color = paint(200, 200, (x, y) => [grain(x, y) * 2, x, y, 255]);
    const gray = paint(200, 200, (x, y) => {
      const v = 100 + (grain(x, y) % 40);
      return [v, v, v, 255];
    });
    expect(isSimpleArtwork(color)).toBe(false);
    expect(isSimpleArtwork(gray)).toBe(false);
  });
});

describe("createTraceSource", () => {
  afterEach(() => vi.restoreAllMocks());

  const toBitmap = ({ width, height, data }: PixelBuffer) => bitmapFromPixels(width, height, data);

  it("downscales once however many retraces ask for it", async () => {
    const source = createTraceSource(await toBitmap(paint(2000, 20, () => WHITE)), [2]);
    const drawImage = vi.spyOn(
      Object.getPrototypeOf(document.createElement("canvas").getContext("2d")!),
      "drawImage",
    );
    await source.info();
    for (const size of ["auto", 1, 2, "auto", 1] as const) await source.bitmapFor(size);
    expect(drawImage).toHaveBeenCalledTimes(1);
  });

  it("gives artwork and black & white more pixels than a photo", async () => {
    const art = createTraceSource(await toBitmap(paint(2000, 20, () => WHITE)));
    expect((await art.bitmapFor("auto")).width).toBe(DETAILED_MAX_DIMENSION);
    const photo = createTraceSource(
      await toBitmap(paint(2000, 300, (x, y) => [grain(x, y) * 2, x % 256, y % 256, 255])),
    );
    expect((await photo.bitmapFor("auto")).width).toBe(PREVIEW_MAX_DIMENSION);
    expect((await photo.bitmapFor(1)).width).toBe(DETAILED_MAX_DIMENSION);
  });

  it("tries again after a failure", async () => {
    const source = createTraceSource(await toBitmap(paint(4, 4, () => WHITE)));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValueOnce(null);
    await expect(source.info()).rejects.toThrow();
    await expect(source.info()).resolves.toBeDefined();
  });
});
