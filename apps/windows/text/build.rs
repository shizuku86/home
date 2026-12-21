//! Reads the Windows app's words from `text/ja/windows/<area>.lang` at the
//! repository's root (docs/text.md) and writes one module per area: a
//! function per key, taking the `{name}`s the text has. The same rules as
//! scripts/text-files.ts, which checks every language in CI.

#[path = "gen.rs"]
mod generate;

use std::collections::BTreeMap;
use std::env;
use std::fs;
use std::path::PathBuf;

use generate::{module_of, parse};

fn main() {
    let root = PathBuf::from(env::var("CARGO_MANIFEST_DIR").expect("cargo sets it"));
    let dir = root.join("../../../text/ja/windows");
    println!("cargo:rerun-if-changed={}", dir.display());
    let mut areas = BTreeMap::new();
    for entry in fs::read_dir(&dir).unwrap_or_else(|error| panic!("{}: {error}", dir.display())) {
        let path = entry.expect("a folder entry").path();
        let Some(area) = path
            .file_name()
            .and_then(|name| name.to_str())
            .and_then(|name| name.strip_suffix(".lang"))
        else {
            continue;
        };
        println!("cargo:rerun-if-changed={}", path.display());
        let source =
            fs::read_to_string(&path).unwrap_or_else(|error| panic!("{}: {error}", path.display()));
        areas.insert(area.to_owned(), parse(&source, &path));
    }
    let out = PathBuf::from(env::var("OUT_DIR").expect("cargo sets it")).join("text.rs");
    let module = module_of(&areas).unwrap_or_else(|why| panic!("text/ja/windows: {why}"));
    fs::write(&out, module).expect("the words could not be written");
}
