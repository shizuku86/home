//! Writes the Swift bindings of this library (apps/ios/scripts/build-rust.sh).

fn main() {
    uniffi::uniffi_bindgen_main()
}
