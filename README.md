# image-to-svg

<!-- claude-arsenal:attribution: added by claude-arsenal's /init. Delete this block to drop it (it is not put back), or set `attribution = false` in the arsenal config.toml. -->
[![Built with claude-arsenal](https://img.shields.io/badge/built%20with-claude--arsenal-d97756)](https://github.com/nuncaeslupus/claude-arsenal)
<!-- /claude-arsenal:attribution -->
[![CI](https://github.com/nuncaeslupus/image-to-svg/actions/workflows/ci.yml/badge.svg)](https://github.com/nuncaeslupus/image-to-svg/actions/workflows/ci.yml)
[![Deploy](https://github.com/nuncaeslupus/image-to-svg/actions/workflows/deploy.yml/badge.svg)](https://github.com/nuncaeslupus/image-to-svg/actions/workflows/deploy.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/nuncaeslupus/image-to-svg/badge)](https://scorecard.dev/viewer/?uri=github.com/nuncaeslupus/image-to-svg)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/18051/badge)](https://www.bestpractices.dev/projects/18051)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Ask DeepWiki](https://img.shields.io/badge/Ask-DeepWiki-blue)](https://deepwiki.com/nuncaeslupus/image-to-svg)
[![Context7](https://img.shields.io/badge/Context7-docs-0a7cff)](https://context7.com/nuncaeslupus/image-to-svg)

<p align="center">
  <img src="https://raw.githubusercontent.com/nuncaeslupus/image-to-svg/main/docs/hero.png" width="100%" alt="Image to SVG: a pixelated landscape picture goes through upload, edit, trace and export, and comes out as clean vector paths with the pen tool's anchors on one ridge; free, private, no ads, and works offline">
</p>

**Convert raster images to SVG in the browser, free and without uploading anything.**

Raster-to-vector conversion is the feature most online converters put behind a
paywall or an upload. image-to-svg runs the [VTracer](https://github.com/visioncortex/vtracer)
engine as WebAssembly on your own device: no server, no upload limit, no account,
and it keeps working offline once loaded.

<p align="center"><img src="https://raw.githubusercontent.com/nuncaeslupus/image-to-svg/demo/demo.gif" alt="Promo video: pixels in, crisp vectors out. A picture is dropped into image-to-svg, traced in the browser and exported; a zoom compares the blurry raster with the sharp SVG; then the colour and detail options, a pile of converted pictures, and the app address" width="820"></p>

## Quick start

Open **<https://nuncaeslupus.github.io/image-to-svg/>** (Spanish:
[`/es/`](https://nuncaeslupus.github.io/image-to-svg/es/)), drop an image, and
download the SVG.

To run it locally:

```bash
git clone https://github.com/nuncaeslupus/image-to-svg.git
cd image-to-svg
npm install
npm run dev
```

## Example

An 80x80 PNG (shown enlarged) traced by the app's VTracer engine with the default
settings (Colors: Auto, Smoothness 50, Detail 50):

| Input: `before.png` (80x80 raster, 4 KB) | Output: `after.svg` (4 paths, 2.6 KB) |
|---|---|
| <img src="docs/example/before.png" width="320" alt="Low-resolution raster of a sun over two mountains and a hill, with visible pixel steps"> | <img src="docs/example/after.svg" width="320" alt="The same scene as smooth vector shapes"> |

The output is plain SVG with a `viewBox`, so it scales to any size:

```xml
<svg viewBox="0 0 80 80" version="1.1" xmlns="http://www.w3.org/2000/svg" width="80" height="80">
<path d="M0 0 C26.4 0 52.8 0 80 0 ..." fill="#F3EDDD" transform="translate(0,0)"/>
...
```

## Features

A wizard: **Upload, Edit, Trace, Export**.

- **Input:** PNG, JPEG, WebP, GIF, BMP and AVIF, up to a size limit.
- **Edit:** crop, rotate (90-degree steps or any angle), zoom.
- **Trace:** Colors (Black & white, a fixed count, or Auto), Smoothness, Detail
  and Contrast; transparent or solid background. Hold to compare with the original.
- **Export:** download or copy the SVG, set the output width and height, see the
  estimated file size and path count.
- **Fast tweaks:** tracing runs in a Web Worker on a downscaled preview;
  background and size changes edit the SVG without retracing.
  Export retraces once at full resolution.
- **Private and offline:** a static site on GitHub Pages, installable as a PWA.

## Why this, not X

| | image-to-svg | When the alternative is the better pick |
|---|---|---|
| **[Potrace](https://potrace.sourceforge.net/)** | Colour tracing in the browser, no install | Potrace is a well-regarded tracer for black-and-white shapes (logos, line art, scans); use it for that, or when you need a CLI or library |
| **[Inkscape](https://inkscape.org/) Trace Bitmap** | Nothing to install; quick crop, rotate and trace in one page | Inkscape when you want to keep editing the paths in a full vector editor |
| **[vectorizer.ai](https://vectorizer.ai/)** | Free, no account, and the image never leaves your device | A hosted AI service may give cleaner results on difficult images; check its pricing and privacy terms |
| **[VTracer](https://github.com/visioncortex/vtracer) CLI** | Same engine, with sliders, live preview and size controls instead of flags | The CLI for batch or scripted conversion, which this site does not offer |

## How it works

The tracer sits behind a `bitmap -> SVG` interface (`src/lib/traceProtocol.ts`).
The engine is VTracer compiled to WASM from `vtracer-wasm/` and shipped in
`src/wasm/`. The sliders are translated to VTracer's native options in
`src/lib/paramTranslation.ts`; a fixed color count is enforced by quantizing the
pixels before tracing (`src/lib/quantize.ts`).

## Limitations

- It traces the pixels it is given; it does not redraw. Blurry or noisy photos
  produce many small shapes.
- No CLI or API: everything happens in the browser UI.
- Open problems are listed in [`docs/known-issues.md`](docs/known-issues.md).

## Development

The Node.js version in `package.json` `engines`.

```bash
npm install
make ci          # lint, typecheck, unit tests, build test
npm run build    # production build into dist/
make hero        # redraw docs/hero.svg and docs/hero.png (needs Chromium + uv)
```

The repo uses the [claude-arsenal](https://github.com/nuncaeslupus/claude-arsenal)
spec, design and execution workflow (`claude-arsenal/`, skills in `.claude/skills/`).

## Related projects

- [claude-arsenal](https://github.com/nuncaeslupus/claude-arsenal) — spec-driven Claude Code workflow and gated task queue.
- [drawspec](https://github.com/nuncaeslupus/drawspec) — declarative diagram spec → clean SVG/PNG/text, writable by LLMs; MCP server included.
- [doc-control](https://github.com/nuncaeslupus/doc-control) — lets AI agents edit Word documents as tracked changes.
- [literary-critic](https://github.com/nuncaeslupus/literary-critic) — LLM manuscript analysis the way a professional editor would.
- [integral-job-search](https://github.com/nuncaeslupus/integral-job-search) — candidate-centred job search run in Claude Code.
- [pdf-password-breaker](https://github.com/nuncaeslupus/pdf-password-breaker) — recovers the password of your own PDF from hints, in the browser.
- [numerador-facturas](https://github.com/nuncaeslupus/numerador-facturas) — numbers PDF invoices in batch, in the browser.
- [nacho-viewer](https://github.com/nuncaeslupus/nacho-viewer) — free desktop Markdown viewer for Linux, Windows and macOS.

## License

MIT — see [LICENSE](LICENSE).
