---
id: t-b3e2fa6b
title: "Cleanup roll-up from the error review"
label: "review cleanup"
priority: 10
---

Small items, one PR:
- Dead code: `fitToFrame` branch and `fitToFrameScale` in `imageEdit.ts` (the design dropped fit-to-frame); `needsFullResRetrace`, `EXPORT_MAX_DIMENSION`; `stubTracer` ships in the production worker bundle (move to tests); the `binary`, `cutout`, `polygon`, `none` modes are never sent.
- `useBakedImage` and `TraceStep` close bitmaps inside `setState` updaters; `wizard.ts` itself explains why updaters must stay pure. Close outside.
- `docs/known-issues.md` still describes a 64 px palette sample; the code samples the 640 px buffer.
- `formatBytes` in `Export.tsx` has no MB step ("5300.0 KB").
- Solid background is always white; consider letting the user pick the colour.
- `imageEdit.ts` header promises pixel-exact round trips; canvas read-back of semi-transparent pixels is not exact (premultiplied alpha). Say so or test it in the browser smoke test.
- `scripts/hero.py` and `scripts/generate-*.mjs` were only skimmed in the review.

Found in the 25 Dec 2026 error review (main b64c035).

## Acceptance gate

```bash
! grep -q "fitToFrame" src/lib/imageEdit.ts && npm run lint && npm run typecheck && npm test
```
