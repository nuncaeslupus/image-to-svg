---
id: t-ad71b6ae
title: "The worker's 'skip superseded requests' guard never skips anything"
label: "supersede guard is inert"
priority: 10
---

## Problem
`src/worker/tracer.worker.ts`: `guard.observe(id)` runs inside `onmessage`, and the trace is one synchronous WASM call reached through microtasks only (`await initVtracer()`). Queued messages are macrotasks, so while request A traces, B and C are not observed; when A ends it is still "latest", and B then starts before C's `onmessage` runs. Every queued request is traced in full.

Confirmed with a Node `MessageChannel` simulation of the same shape: three queued requests, all three traced (A, B, C).

Effect: after a slow trace (several seconds on a photo), each change made meanwhile costs another full trace before the wanted one starts. The unit tests pass because they call `observe` by hand.

## Fix (pick one)
- Yield one macrotask (`await new Promise(r => setTimeout(r))` or a `MessageChannel` hop) before starting the trace, then check `isSuperseded`.
- Or drop the guard and have the main thread `terminate()` and respawn the worker when a new request supersedes a running one (also cancels the running trace; WASM re-init is cheap from the HTTP cache).

Test: post three requests back to back through a real message queue and assert only the last one reaches the tracer. Make the test deterministic: hold the first trace open (a tracer double that waits on a promise) until all three messages are queued.

Found in the 25 Dec 2026 error review (main b64c035).

## Acceptance gate

```bash
grep -q "queued requests" tests/worker/tracerProtocol.test.ts && npx vitest run tests/worker/tracerProtocol.test.ts
```
