#!/bin/sh
# Builds the rules of the night restriction (crates/restriction-ffi) for
# iOS and writes apps/ios/Generated: the Swift bindings (Swift/) and
# RestrictionFFI.xcframework (device and simulator). Needs a Mac with Xcode
# and rustup; run it before `xcodegen generate`.
set -eu

crates="$(cd "$(dirname "$0")/../../../crates" && pwd)"
out="$(cd "$(dirname "$0")/.." && pwd)/Generated"
cd "$crates"

# rust-toolchain.toml in crates/ names the toolchain these targets join.
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
for target in aarch64-apple-ios aarch64-apple-ios-sim; do
  cargo build --locked --release -p home-restriction-ffi --target "$target"
done
# The generator reads the bindings from a library built for this Mac.
cargo build --locked --release -p home-restriction-ffi

rm -rf "$out"
mkdir -p "$out/Swift" "$out/bindings" "$out/headers"
cargo run --locked --release -p home-restriction-ffi --features bindgen \
  --bin uniffi-bindgen -- generate \
  --library target/release/libhome_restriction_ffi.dylib \
  --language swift --out-dir "$out/bindings"
mv "$out/bindings/home_restriction_ffi.swift" "$out/Swift/"
mv "$out/bindings/home_restriction_ffiFFI.h" "$out/headers/"
mv "$out/bindings/home_restriction_ffiFFI.modulemap" "$out/headers/module.modulemap"
xcodebuild -create-xcframework \
  -library target/aarch64-apple-ios/release/libhome_restriction_ffi.a -headers "$out/headers" \
  -library target/aarch64-apple-ios-sim/release/libhome_restriction_ffi.a -headers "$out/headers" \
  -output "$out/RestrictionFFI.xcframework"
rm -rf "$out/bindings" "$out/headers"
