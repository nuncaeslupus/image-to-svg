/**
 * Downscaling before the trace (T11 — see status/plan.md "Data flow" step 4 and
 * status/specification.md §6 risk row on large images freezing the tab).
 *
 * VTracer's cost scales with pixel count and noise, so tracing a camera photo at
 * full resolution blows the ~5s preview budget by an order of magnitude.
 */
import type { PixelBuffer, Pixels } from "./imageEdit";
import { buildBuckets, significantColorCount } from "./quantize";

/** Long-edge cap, in pixels, for a color trace of a photo. The preview and the
 * exported file are the same trace, so what you tweak is what you download.
 *
 * It keeps even a worst-case noisy 12MP photo inside the ~5s budget
 * (`tests/perf/previewBudget.test.ts`): a color trace's cost explodes
 * super-linearly with resolution on noisy content (768 measured ~7.4s, 1024
 * ~20s), so 640 is the highest value with real headroom. */
export const PREVIEW_MAX_DIMENSION = 640;

/** Long-edge cap for what traces cheaply at any size: Black & white (one color,
 * few paths) and simple artwork ({@link isSimpleArtwork}). Logos and line art
 * need the pixels — at 640 thin strokes break up. */
export const DETAILED_MAX_DIMENSION = 1536;

/** Most distinct colors for which downscaling picks an existing color. */
const FLAT_PALETTE_MAX = 64;

/**
 * Scales `pixels` down to fit `maxDimension` on the long edge, or returns them
 * unchanged when they already fit.
 *
 * Each output pixel summarises the whole source area it covers. Photos and
 * antialiased art are averaged. Flat art (few exact colors) takes the most
 * common color of the area instead, so no in-between color appears at an edge
 * to be traced as a fringe or to claim a palette slot.
 */
export function downscalePixels(pixels: PixelBuffer, maxDimension: number): PixelBuffer {
  const longestEdge = Math.max(pixels.width, pixels.height);
  if (longestEdge <= maxDimension) return pixels;
  const width = Math.max(1, Math.round((pixels.width * maxDimension) / longestEdge));
  const height = Math.max(1, Math.round((pixels.height * maxDimension) / longestEdge));
  const cols = spans(pixels.width, width);
  const rows = spans(pixels.height, height);
  const flat = indexColors(pixels.data);
  const data = flat
    ? majority(flat, pixels.width, cols, rows)
    : average(pixels.data, pixels.width, cols, rows);
  return { width, height, data };
}

/** The source pixels one output pixel covers, with the covered share of each. */
interface Span {
  start: number;
  weights: number[];
}

function spans(source: number, target: number): Span[] {
  return Array.from({ length: target }, (_, i) => {
    const from = (i * source) / target;
    const to = ((i + 1) * source) / target;
    const start = Math.floor(from);
    const end = Math.min(source, Math.ceil(to));
    const weights: number[] = [];
    for (let s = start; s < end; s++) weights.push(Math.min(s + 1, to) - Math.max(s, from));
    return { start, weights };
  });
}

function average(src: Pixels, srcWidth: number, cols: Span[], rows: Span[]): Pixels {
  const out = new Uint8ClampedArray(cols.length * rows.length * 4);
  let o = 0;
  for (const row of rows) {
    for (const col of cols) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let area = 0;
      for (let y = 0; y < row.weights.length; y++) {
        let i = ((row.start + y) * srcWidth + col.start) * 4;
        for (let x = 0; x < col.weights.length; x++, i += 4) {
          const weight = row.weights[y] * col.weights[x];
          // Weighted by alpha, so invisible pixels don't tint the result.
          const visible = weight * src[i + 3];
          r += src[i] * visible;
          g += src[i + 1] * visible;
          b += src[i + 2] * visible;
          a += visible;
          area += weight;
        }
      }
      if (a > 0) {
        out[o] = r / a;
        out[o + 1] = g / a;
        out[o + 2] = b / a;
        out[o + 3] = a / area;
      }
      o += 4;
    }
  }
  return out;
}

interface IndexedPixels {
  /** RGBA of each palette entry, 4 bytes apiece. */
  palette: number[];
  index: Uint8Array;
}

/** `data` as palette indices, or `null` past {@link FLAT_PALETTE_MAX} colors
 * (a photo gives up within a few pixels). */
function indexColors(data: Pixels): IndexedPixels | null {
  const ids = new Map<number, number>();
  const palette: number[] = [];
  const index = new Uint8Array(data.length / 4);
  let lastKey = -1;
  let lastId = 0;
  for (let p = 0, i = 0; p < index.length; p++, i += 4) {
    const key = ((data[i] << 24) | (data[i + 1] << 16) | (data[i + 2] << 8) | data[i + 3]) >>> 0;
    if (key !== lastKey) {
      let id = ids.get(key);
      if (id === undefined) {
        id = ids.size;
        if (id === FLAT_PALETTE_MAX) return null;
        ids.set(key, id);
        palette.push(data[i], data[i + 1], data[i + 2], data[i + 3]);
      }
      lastKey = key;
      lastId = id;
    }
    index[p] = lastId;
  }
  return { palette, index };
}

function majority(
  { palette, index }: IndexedPixels,
  srcWidth: number,
  cols: Span[],
  rows: Span[],
): Pixels {
  const out = new Uint8ClampedArray(cols.length * rows.length * 4);
  const votes = new Float64Array(FLAT_PALETTE_MAX);
  let o = 0;
  for (const row of rows) {
    for (const col of cols) {
      let best = index[row.start * srcWidth + col.start];
      for (let y = 0; y < row.weights.length; y++) {
        const p = (row.start + y) * srcWidth + col.start;
        for (let x = 0; x < col.weights.length; x++) {
          const id = index[p + x];
          votes[id] += row.weights[y] * col.weights[x];
          if (votes[id] > votes[best]) best = id;
        }
      }
      for (let y = 0; y < row.weights.length; y++) {
        const p = (row.start + y) * srcWidth + col.start;
        for (let x = 0; x < col.weights.length; x++) votes[index[p + x]] = 0;
      }
      out[o++] = palette[best * 4];
      out[o++] = palette[best * 4 + 1];
      out[o++] = palette[best * 4 + 2];
      out[o++] = palette[best * 4 + 3];
    }
  }
  return out;
}

/** Simple artwork has at most this many meaningful colors... */
const SIMPLE_COLORS_MAX = 16;
/** ...and at most this share of neighboring pixels with different colors. */
const SIMPLE_EDGES_MAX = 0.1;

/**
 * Whether an image is a logo, icon or drawing — large areas of few colors — as
 * opposed to a photo or texture. Trace time follows the number of small regions,
 * so this is what decides if it can be traced at {@link DETAILED_MAX_DIMENSION}.
 * Tolerates antialiased edges, which exact color counting does not.
 */
export function isSimpleArtwork({ width, height, data }: PixelBuffer): boolean {
  if (significantColorCount(buildBuckets(data)) > SIMPLE_COLORS_MAX) return false;
  const differs = (a: number, b: number) =>
    data[a] >> 3 !== data[b] >> 3 ||
    data[a + 1] >> 3 !== data[b + 1] >> 3 ||
    data[a + 2] >> 3 !== data[b + 2] >> 3 ||
    data[a + 3] >> 3 !== data[b + 3] >> 3;
  let edges = 0;
  let pairs = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (x + 1 < width) {
        pairs += 1;
        if (differs(i, i + 4)) edges += 1;
      }
      if (y + 1 < height) {
        pairs += 1;
        if (differs(i, i + width * 4)) edges += 1;
      }
    }
  }
  return edges <= pairs * SIMPLE_EDGES_MAX;
}
