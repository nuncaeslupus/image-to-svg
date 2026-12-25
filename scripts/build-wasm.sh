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

# Panic messages embed source paths; map them so the output does not depend on
# (or reveal) the folder it was built in.
export RUSTFLAGS="--remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=/cargo --remap-path-prefix=$crate=/vtracer-wasm"
export CARGO_TARGET_DIR="$target"
cd "$crate"
cargo build --release --locked --target wasm32-unknown-unknown
wasm-bindgen --target web --remove-name-section --remove-producers-section --out-dir "$root/src/wasm" --out-name vtracer_wasm \
  "$target/wasm32-unknown-unknown/release/vtracer_wasm.wasm"
