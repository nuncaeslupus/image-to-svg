---
id: t-ca0a4c75
title: "Rethink: trace and export resolution (README promises a full-resolution export that does not exist)"
label: "trace/export resolution"
requires: [human:gate]
priority: 1
---

## What is wrong
- README says "Export retraces once at full resolution". The code does not: `ExportStep` reuses the preview SVG, traced at 640 px on the long edge (1536 px for black and white). `EXPORT_MAX_DIMENSION` and `needsFullResRetrace` in `previewDownscale.ts` are leftovers of the removed feature.
- The downscale to 640 px is nearest-neighbour (`resizePixelsNearestNeighbor`). From a 4000 px logo it keeps one pixel in six, so 1 to 5 px lines and small text vanish or break up before the tracer sees them. This was chosen on purpose so swatches match the trace, but it costs quality exactly on the logos and icons the tool is aimed at.
- 640 px was sized for the worst case (a noisy photo). Flat artwork traces far faster and could afford much more.

## Options (Ivan decides)
1. Default proposal: keep one resolution for preview and export, but make it adaptive: flat sources (`isFlatSource`) and small palettes trace at up to 1536 to 2048 px, photos stay at 640. Downscale with area averaging and then snap to the palette (the fixed-count path already quantizes, so no blended colours survive). Fix the README.
2. Bring back an optional "high quality" export retrace with a time warning.
3. Keep behaviour, only fix the README and delete the dead constants.

Whichever is chosen, the README line and the dead code must go. Measure with `tests/perf/previewBudget.test.ts` before raising any cap.

Found in the 25 Dec 2026 error review (main b64c035).

## Acceptance gate

```bash
! grep -q "retraces once at full resolution" README.md && npm test
```
