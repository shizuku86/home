//! The Windows app's words, from `text/ja/windows/<area>.lang` (docs/text.md):
//! `home_text::tray::open()`, `home_text::night::wake_from(time)`. Only
//! Japanese for now.

include!(concat!(env!("OUT_DIR"), "/text.rs"));

// The rules build.rs writes with, tested here.
#[cfg(test)]
#[path = "../gen.rs"]
mod generate;
