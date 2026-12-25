# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Security lint rules (`eslint-plugin-security`) and a `fast-check` fuzz test for image decoding and SVG helpers.
- Browser-based raster-to-SVG converter running the VTracer engine as WebAssembly
  on the user's device: no server, no upload, works offline as a PWA.
- Wizard flow: Upload, Edit (crop, rotate, zoom), Trace, Export.
- Input formats: PNG, JPEG, WebP, GIF, BMP and AVIF.
- Trace controls: Colors (black and white, fixed count or auto), Smoothness,
  Detail and Contrast; transparent or solid background; hold to compare with the original.
- Export: download or copy the SVG, set output width and height, estimated file size and path count.
- Tracing in a Web Worker on a downscaled copy; the exported file is the previewed trace.
- Black & white: an Invert switch, already on for light artwork on a dark or transparent background.
- English and Spanish interfaces and FAQ.
