/**
 * What the tracer needs from the edited image, computed once per image: the two
 * downscaled buffers and what the tweak panel shows about them. Reading a large
 * image back and scaling it takes long enough to stall the page, so slider
 * changes must not repeat it.
 */
import { bitmapFromPixels, readImagePixels, type PixelBuffer } from "./imageEdit";
import {
  DETAILED_MAX_DIMENSION,
  downscalePixels,
  isSimpleArtwork,
  PREVIEW_MAX_DIMENSION,
} from "./previewDownscale";
import {
  buildBuckets,
  medianCutPalette,
  rgbToHex,
  significantColorCount,
  suggestInvert,
} from "./quantize";
import type { PaletteSize } from "./traceProtocol";

export interface SourceInfo {
  /** Real swatch colors per color count, from the very buffer a color trace
   * uses, so they match the result. */
  previews: Record<string, string[]>;
  /** How many colors the image meaningfully has (caps the offered counts). */
  maxColors: number;
  /** Whether Black & white should start inverted. */
  invert: boolean;
}

export interface TraceSource {
  info(): Promise<SourceInfo>;
  /** A new bitmap at the right resolution for `paletteSize`; the caller owns it. */
  bitmapFor(paletteSize: PaletteSize): Promise<ImageBitmap>;
}

interface Prepared {
  color: PixelBuffer;
  bw: PixelBuffer;
  info: SourceInfo;
}

/** `swatchCounts` are the color counts to compute swatches for. */
export function createTraceSource(
  image: ImageBitmap,
  swatchCounts: readonly number[] = [],
): TraceSource {
  let prepared: Promise<Prepared> | null = null;

  async function prepare(): Promise<Prepared> {
    const bw = downscalePixels(await readImagePixels(image), DETAILED_MAX_DIMENSION);
    const small = downscalePixels(bw, PREVIEW_MAX_DIMENSION);
    const color = isSimpleArtwork(small) ? bw : small;
    const buckets = buildBuckets(color.data);
    const previews: Record<string, string[]> = {};
    for (const n of swatchCounts) {
      previews[String(n)] = medianCutPalette(buckets, n).map(rgbToHex);
    }
    return {
      color,
      bw,
      info: {
        previews,
        maxColors: significantColorCount(buckets),
        invert: suggestInvert(small.data, small.width, small.height),
      },
    };
  }

  function get(): Promise<Prepared> {
    // Forget a failure, so "Try again" really tries again.
    prepared ??= prepare().catch((error: unknown) => {
      prepared = null;
      throw error;
    });
    return prepared;
  }

  return {
    info: async () => (await get()).info,
    bitmapFor: async (paletteSize) => {
      const { color, bw } = await get();
      const { width, height, data } = paletteSize === 1 ? bw : color;
      return bitmapFromPixels(width, height, data);
    },
  };
}
