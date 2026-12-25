---
id: t-ef902dbf
title: "Committed WASM binary is not rebuilt or checked by CI; deploy does not wait for CI"
label: "verify wasm and gate deploy"
priority: 5
---

## Problem
- `src/wasm/vtracer_wasm_bg.wasm` and its JS glue are committed build output of `vtracer-wasm/`. No script, Makefile target or workflow builds them, and CONTRIBUTING does not say how. Nobody can tell whether the shipped binary matches the Rust source and `Cargo.lock`, and a Dependabot cargo update changes the lock file without changing what ships.
- `deploy.yml` runs on every push to `main` with only `npm run build`; it does not depend on the CI workflow, so a red commit still deploys.
- `npm audit` reports 11 advisories (2 high), all in dev dependencies (`npm audit --omit=dev` is clean). Dependabot is monthly.

## Fix
- Add `make wasm` (pinned Rust toolchain, `wasm-bindgen-cli` version matching `Cargo.lock`, `--locked`) and document it.
- CI job: rebuild and fail when `src/wasm/` differs (or, if byte-reproducibility is impractical, build in CI and stop committing the binary).
- Make deploy run from `workflow_run` of a green CI, or run the test steps inside the build job.
- Run `npm audit fix` and consider weekly security updates.

Found in the 25 Dec 2026 error review (main b64c035).

## Acceptance gate

```bash
make wasm && git diff --exit-code -- src/wasm && grep -qi "wasm" .github/workflows/ci.yml
```
