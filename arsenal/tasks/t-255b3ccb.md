---
id: t-255b3ccb
title: "Ctrl/Cmd+R in the Edit step rotates the image instead of reloading"
label: "R shortcut blocks reload"
priority: 10
---

## Problem
`src/components/Editor/Editor.tsx` (window `keydown` handler): the `r`/`R` branch has no modifier check. After the Ctrl+Z / Ctrl+Y branches fall through, `Ctrl+R`, `Cmd+R` and `Ctrl+Shift+R` reach `event.preventDefault()` and `rotate90(...)`. So on the Edit step the browser reload shortcut is swallowed and the image rotates. Confirmed by reading.

Same handler: Ctrl+Z / Ctrl+Y are intercepted before the `typing` check, so they would also be stolen from any text input (none on this step today).

## Fix
- Ignore `r` when `ctrlKey`, `metaKey` or `altKey` is held.
- Move the `typing` check above the undo/redo branches.
- Add tests in the Editor/EditStep test file for both.

Found in the 25 Dec 2026 error review (main b64c035).

## Acceptance gate

```bash
grep -q "does not rotate on Ctrl+R" src/steps/EditStep.test.tsx && npx vitest run src/steps/EditStep.test.tsx
```
