//! Reads the Windows app's words from `text/ja/windows/<area>.lang` at the
//! repository's root (docs/text.md) and writes one module per area: a
//! function per key, taking the `{name}`s the text has. The same rules as
//! scripts/text-files.ts, which checks every language in CI.

use std::collections::BTreeMap;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};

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
    fs::write(&out, module_of(&areas)).expect("the words could not be written");
}

/// `key = text` lines; `#` comments and blank lines skipped; `\n` and `\\`.
fn parse(source: &str, file: &Path) -> Vec<(String, String)> {
    let mut table: Vec<(String, String)> = Vec::new();
    for (at, line) in source.trim_start_matches('\u{feff}').lines().enumerate() {
        let fail = |why: &str| -> ! { stop(file, at, why) };
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let Some((key, text)) = line.split_once('=') else {
            fail("「キー = 文言」の形ではありません");
        };
        let key = key.trim();
        let valid_key = key.chars().next().is_some_and(|c| c.is_ascii_alphabetic())
            && key
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || ".-_".contains(c));
        if !valid_key {
            fail("キーは英字で始め、英数字と . _ - で書いてください");
        }
        if table.iter().any(|(seen, _)| seen == key) {
            fail(&format!("キー「{key}」が2回あります"));
        }
        let text = unescape(text.trim());
        if names_of(&text).is_none() {
            fail("{ と } は {名前} の形でだけ使えます");
        }
        table.push((key.to_owned(), text));
    }
    table
}

/// Stops the build, naming the line.
fn stop(file: &Path, at: usize, why: &str) -> ! {
    panic!("{}:{}: {why}", file.display(), at + 1)
}

fn unescape(text: &str) -> String {
    let mut out = String::new();
    let mut chars = text.chars();
    while let Some(c) = chars.next() {
        if c != '\\' {
            out.push(c);
            continue;
        }
        match chars.next() {
            Some('n') => out.push('\n'),
            Some('\\') => out.push('\\'),
            Some(other) => {
                out.push('\\');
                out.push(other);
            }
            None => out.push('\\'),
        }
    }
    out
}

/// The `{name}`s of a text in order, or None if a brace is not one.
fn names_of(text: &str) -> Option<Vec<String>> {
    let mut names = Vec::new();
    let mut rest = text;
    while let Some(open) = rest.find(['{', '}']) {
        if rest[open..].starts_with('}') {
            return None;
        }
        let close = rest[open..].find('}')? + open;
        let name = &rest[open + 1..close];
        let valid = name.chars().next().is_some_and(|c| c.is_ascii_alphabetic())
            && name.chars().all(|c| c.is_ascii_alphanumeric());
        if !valid {
            return None;
        }
        names.push(name.to_owned());
        rest = &rest[close + 1..];
    }
    Some(names)
}

/// `wakeFrom` → `wake_from`.
fn snake(name: &str) -> String {
    let mut out = String::new();
    for c in name.chars() {
        if c.is_ascii_uppercase() {
            out.push('_');
            out.push(c.to_ascii_lowercase());
        } else {
            out.push(c);
        }
    }
    out
}

/// `wake.from-hint` → `wake_from_hint`.
fn ident(key: &str) -> String {
    snake(&key.replace(['.', '-'], "_"))
}

fn module_of(areas: &BTreeMap<String, Vec<(String, String)>>) -> String {
    let mut out = String::from("// Written by build.rs from text/ja/windows/*.lang.\n");
    for (area, table) in areas {
        out += &format!(
            "\n/// The words of `text/ja/windows/{area}.lang`.\npub mod {} {{\n",
            ident(area)
        );
        for (key, text) in table {
            let names = names_of(text).expect("checked when read");
            let mut unique: Vec<&String> = Vec::new();
            for name in &names {
                if !unique.contains(&name) {
                    unique.push(name);
                }
            }
            out += &format!("    /// `{key}`: {}\n", text.replace('\n', " "));
            if unique.is_empty() {
                out += &format!(
                    "    pub fn {}() -> &'static str {{\n        {text:?}\n    }}\n",
                    ident(key)
                );
            } else {
                let params: Vec<String> = unique
                    .iter()
                    .map(|name| format!("{}: impl std::fmt::Display", snake(name)))
                    .collect();
                let mut format = text.clone();
                for name in &unique {
                    format =
                        format.replace(&format!("{{{name}}}"), &format!("{{{}}}", snake(name)));
                }
                out += &format!(
                    "    pub fn {}({}) -> String {{\n        format!({format:?})\n    }}\n",
                    ident(key),
                    params.join(", ")
                );
            }
        }
        out += "    /// Every key and its text, for the app's own pages.\n    pub const TABLE: &[(&str, &str)] = &[\n";
        for (key, text) in table {
            out += &format!("        ({key:?}, {text:?}),\n");
        }
        out += "    ];\n}\n";
    }
    out
}
