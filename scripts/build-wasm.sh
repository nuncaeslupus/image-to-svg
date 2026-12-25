#!/usr/bin/env bash
# Rebuild src/wasm/ from vtracer-wasm/ (same inputs, same bytes). Run it through
# `make wasm`; CI runs it too and fails when the committed files differ.
#
# Needs rustup (the toolchain is pinned in vtracer-wasm/rust-toolchain.toml) and
# the wasm-bindgen CLI at the version locked in vtracer-wasm/Cargo.lock.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
crate="$root/vtracer-wasm"
target="$crate/target"

want="$(grep -A1 '^name = "wasm-bindgen"$' "$crate/Cargo.lock" | sed -n 's/^version = "\(.*\)"$/\1/p')"
have="$(wasm-bindgen --version 2>/dev/null | awk '{print $2}' || true)"
if [ "$have" != "$want" ]; then
  echo "wasm-bindgen CLI $want is needed (found: ${have:-none})." >&2
  echo "Install it with: cargo install wasm-bindgen-cli --version $want --locked" >&2
  exit 1
fi

cd "$crate"
# Panic messages embed source paths; map them so the output does not depend on
# (or reveal) where it was built. The standard library's are already mapped to
# /rustc/<commit>, except when the rust-src component is installed.
commit="$(rustc -vV | sed -n 's/^commit-hash: //p')"
sep=$'\x1f' # CARGO_ENCODED_RUSTFLAGS keeps paths with spaces in one piece
export CARGO_ENCODED_RUSTFLAGS="--remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=/cargo${sep}--remap-path-prefix=$crate=/vtracer-wasm${sep}--remap-path-prefix=$(rustc --print sysroot)/lib/rustlib/src/rust=/rustc/$commit"
export CARGO_TARGET_DIR="$target"
cargo build --release --locked --target wasm32-unknown-unknown
wasm-bindgen --target web --remove-name-section --remove-producers-section --out-dir "$root/src/wasm" --out-name vtracer_wasm \
  "$target/wasm32-unknown-unknown/release/vtracer_wasm.wasm"
