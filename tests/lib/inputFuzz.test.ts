// Fuzz test: uploaded files and traced SVG text are untrusted input. Whatever the
// bytes or markup, decodeImage must resolve or reject with its typed
// ImageDecodeError, and the SVG string helpers must return without throwing.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decodeImage, ImageDecodeError } from "../../src/lib/imageDecode";
import { applyViewBoxOverride, ensureViewBox, estimateSvg } from "../../src/lib/svgExport";
import { highlightSvg } from "../../src/lib/svgHighlight";

const MAGIC = [
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  [0xff, 0xd8, 0xff],
  [0x47, 0x49, 0x46, 0x38],
  [0x42, 0x4d],
  [],
];
const fileArb = fc
  .tuple(
    fc.constantFrom(...MAGIC),
    fc.uint8Array({ maxLength: 64 }),
    fc.oneof(fc.string(), fc.constantFrom("image/png", "image/jpeg", "image/bmp", "")),
  )
  .map(([magic, rest, type]) => new File([new Uint8Array([...magic, ...rest])], "f", { type }));

const FRAGMENTS = [
  "<svg",
  "</svg>",
  " viewBox='",
  '"',
  "'",
  "=",
  " width=",
  " height=",
  "<!--",
  "-->",
  "<path d='M0 0'/>",
  "<![CDATA[",
  "$&",
  "<",
  ">",
  "\u0000",
];
const svgArb = fc
  .array(fc.oneof(fc.string(), fc.constantFrom(...FRAGMENTS)), { maxLength: 30 })
  .map((parts) => parts.join(""));

describe("input fuzzing", () => {
  it("decodeImage resolves or rejects with ImageDecodeError", async () => {
    await fc.assert(
      fc.asyncProperty(fileArb, async (file) => {
        try {
          await decodeImage(file);
        } catch (error) {
          expect(error).toBeInstanceOf(ImageDecodeError);
        }
      }),
      { numRuns: 200 },
    );
  });

  it("SVG helpers never throw on arbitrary markup", () => {
    fc.assert(
      fc.property(svgArb, fc.string(), (svg, viewBox) => {
        expect(typeof ensureViewBox(svg)).toBe("string");
        expect(typeof applyViewBoxOverride(svg, { viewBox, width: 1, height: 2 })).toBe("string");
        expect(Array.isArray(highlightSvg(svg))).toBe(true);
        expect(estimateSvg(svg)).toBeDefined();
      }),
      { numRuns: 200 },
    );
  });
});
