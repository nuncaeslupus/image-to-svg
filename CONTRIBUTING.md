# Contributing to image-to-svg

> **Issues are welcome; pull requests are not accepted for now.** This project is
> maintained by one person who reviews and writes every change themselves, so
> outside pull requests are closed without review. If you have a fix, describe it
> in an [issue](https://github.com/nuncaeslupus/image-to-svg/issues/new/choose) — a snippet
> or diff pasted there is fine, and you will be credited if it is used. Security
> problems: see [SECURITY.md](SECURITY.md). The rest of this page describes how the
> project is built, for reference.

## Getting set up

```bash
npm install
npm run dev     # local dev server
npm run e2e     # browser smoke test (once: npx playwright install chromium)
make ci         # format check, lint, typecheck, unit tests, build test
```

Node.js as in `.nvmrc` / `package.json` `engines`. Everything runs in the
browser; there is no server to set up.

`src/wasm/` is build output of `vtracer-wasm/`, committed so the app builds without
Rust. After changing the Rust source or its `Cargo.lock`, run `make wasm` and commit
the result; CI rebuilds it and fails when the bytes differ. It needs `rustup` (the
toolchain is pinned in `vtracer-wasm/rust-toolchain.toml`) and `wasm-bindgen-cli` at
the version in `Cargo.lock`; the script says which one when it is missing. A `wasm-bindgen` bump also needs its new
version and SHA-256 in the `wasm` job of `ci.yml`. Build on x86-64 Linux, as CI does:
other hosts have not been checked for identical bytes.

## What a change should look like

* **Commits** follow [Conventional Commits](https://www.conventionalcommits.org)
  — `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`.
* **Tests carry their reasoning.** Tracing and quantizing bugs are visual, so
  a test should say in a comment which image went wrong.
* **Known problems** are listed in [`docs/known-issues.md`](docs/known-issues.md);
  check it before reporting.
* CI (`.github/workflows/ci.yml`) runs the same gate as `make ci`, plus the browser smoke
  test and the WASM rebuild check.

## Reporting a bug

Please include **the input image** (or a small one that shows the same problem),
the trace settings you used, and your browser and OS. The issue template asks
for them.

## Licence

By contributing you agree that your contribution is licensed under the MIT
licence, the same as the rest of the project.

## Secure development

- `npm run lint` runs `eslint-plugin-security` with its rules at error level, except `detect-object-injection`, which is off because it flags all pixel-buffer indexing; a suppression needs a comment saying why that line is safe.
- `tests/lib/inputFuzz.test.ts` fuzzes `decodeImage` and the SVG helpers with `fast-check`: they must succeed or fail with `ImageDecodeError`, never crash.
- Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md), never in a public issue.
