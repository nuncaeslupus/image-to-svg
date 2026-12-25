import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decodeImage, ImageDecodeError, MAX_WORKING_DIMENSION } from "../../src/lib/imageDecode";

const fixturesDir = resolve(dirname(fileURLToPath(import.meta.url)), "../fixtures");

function loadFixture(name: string, type: string): File {
  const bytes = readFileSync(resolve(fixturesDir, name));
  return new File([bytes], name, { type });
}

describe("decodeImage", () => {
  it.each([
    ["sample.png", "image/png"],
    ["sample.jpg", "image/jpeg"],
    ["sample.webp", "image/webp"],
    ["sample.gif", "image/gif"],
    ["sample.bmp", "image/bmp"],
  ])("test_decodeImage_supportedFormats_returnsImageBitmap (%s)", async (fileName, mimeType) => {
    const file = loadFixture(fileName, mimeType);

    const { bitmap, width, height } = await decodeImage(file);

    expect(width).toBeGreaterThan(0);
    expect(height).toBeGreaterThan(0);
    expect([bitmap.width, bitmap.height]).toEqual([width, height]);
  });

  it("test_decodeImage_unsupportedFile_rejectsWithError", async () => {
    const file = loadFixture("sample.txt", "text/plain");

    const attempt = decodeImage(file);

    await expect(attempt).rejects.toBeInstanceOf(ImageDecodeError);
    await expect(attempt).rejects.toMatchObject({ code: "unsupported-format" });
  });
});

describe("very large images", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** An `Image` that reports `width` × `height` for any file. */
  function stubSize(width: number, height: number) {
    vi.stubGlobal(
      "Image",
      class {
        naturalWidth = width;
        naturalHeight = height;
        onload: (() => void) | null = null;
        set src(_url: string) {
          queueMicrotask(() => this.onload?.());
        }
      },
    );
    const decode = vi.fn((_file: Blob, options?: ImageBitmapOptions) => {
      const scale = options
        ? (options.resizeWidth ?? 0) / width || (options.resizeHeight ?? 0) / height
        : 1;
      return Promise.resolve({ width: width * scale, height: height * scale, close() {} });
    });
    vi.stubGlobal("createImageBitmap", decode);
    return decode;
  }

  it("decodes to a capped working copy and reports the original size", async () => {
    // A 15000 px PNG can be a few MB, and its canvas stays blank on iOS.
    stubSize(6000, 15000);
    const decoded = await decodeImage(loadFixture("sample.png", "image/png"));
    expect([decoded.width, decoded.height]).toEqual([6000, 15000]);
    expect(decoded.bitmap.height).toBe(MAX_WORKING_DIMENSION);
    expect(decoded.bitmap.width / decoded.bitmap.height).toBeCloseTo(0.4);
  });

  it("leaves an image at the cap alone", async () => {
    const decode = stubSize(MAX_WORKING_DIMENSION, 100);
    await decodeImage(loadFixture("sample.png", "image/png"));
    expect(decode).toHaveBeenCalledWith(expect.any(Blob));
  });

  it("refuses an absurd size without decoding it", async () => {
    const decode = stubSize(30000, 30000);
    await expect(decodeImage(loadFixture("sample.png", "image/png"))).rejects.toMatchObject({
      code: "too-many-pixels",
    });
    expect(decode).not.toHaveBeenCalled();
  });
});
