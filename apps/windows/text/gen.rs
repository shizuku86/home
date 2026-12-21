//! The rules build.rs reads the `.lang` files with and the Rust it writes
//! (the same rules as scripts/text-files.ts), kept apart so they are tested.

use std::collections::BTreeMap;
use std::path::Path;

/// `key = text` lines; `#` comments and blank lines skipped; `\n` and `\\`.
pub fn parse(source: &str, file: &Path) -> Vec<(String, String)> {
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

/// `wakeFrom` → `wake_from`, `URL` → `url`.
fn snake(name: &str) -> String {
    let mut out = String::new();
    let mut previous_lower = false;
    for c in name.chars() {
        if c.is_ascii_uppercase() && previous_lower {
            out.push('_');
        }
        previous_lower = c.is_ascii_lowercase() || c.is_ascii_digit();
        out.push(c.to_ascii_lowercase());
    }
    out
}

/// Rust's words, which cannot name a function or an argument.
const KEYWORDS: &[&str] = &[
    "abstract", "as", "async", "await", "become", "box", "break", "const", "continue", "crate",
    "do", "dyn", "else", "enum", "extern", "false", "final", "fn", "for", "gen", "if", "impl",
    "in", "let", "loop", "macro", "match", "mod", "move", "mut", "override", "priv", "pub", "ref",
    "return", "self", "static", "struct", "super", "trait", "true", "try", "type", "typeof",
    "unsafe", "unsized", "use", "virtual", "where", "while", "yield",
];

/// The name, unless Rust keeps it for itself.
fn usable(name: String, what: &str) -> Result<String, String> {
    if KEYWORDS.contains(&name.as_str()) {
        Err(format!(
            "{what} は Rust の予約語「{name}」になるので使えません"
        ))
    } else {
        Ok(name)
    }
}

/// `wake.from-hint` → `wake_from_hint`.
fn ident(key: &str) -> String {
    snake(&key.replace(['.', '-'], "_"))
}

pub fn module_of(areas: &BTreeMap<String, Vec<(String, String)>>) -> Result<String, String> {
    let mut out = String::from("// Written by build.rs from text/ja/windows/*.lang.\n");
    for (area, table) in areas {
        let module = usable(ident(area), &format!("{area}.lang"))?;
        out += &format!("\n/// The words of `text/ja/windows/{area}.lang`.\npub mod {module} {{\n");
        let mut functions: BTreeMap<String, &str> = BTreeMap::new();
        for (key, text) in table {
            let function = usable(ident(key), &format!("{area}.lang の「{key}」"))?;
            if let Some(other) = functions.insert(function.clone(), key) {
                return Err(format!(
                    "{area}.lang の「{other}」と「{key}」は、どちらも Rust の名前 {function} になります"
                ));
            }
            let names = names_of(text).expect("checked when read");
            let mut unique: Vec<&String> = Vec::new();
            for name in &names {
                if !unique.contains(&name) {
                    unique.push(name);
                }
            }
            let mut params: BTreeMap<String, &String> = BTreeMap::new();
            for name in &unique {
                let param = usable(
                    snake(name),
                    &format!("{area}.lang の「{key}」の {{{name}}}"),
                )?;
                if let Some(other) = params.insert(param.clone(), name) {
                    return Err(format!(
                        "{area}.lang の「{key}」の {{{other}}} と {{{name}}} は、どちらも Rust の名前 {param} になります"
                    ));
                }
            }
            out += &format!("    /// `{key}`: {}\n", text.replace('\n', " "));
            if unique.is_empty() {
                out += &format!(
                    "    pub fn {function}() -> &'static str {{\n        {text:?}\n    }}\n"
                );
            } else {
                let mut format = text.clone();
                let mut args = Vec::new();
                for (param, name) in &params {
                    format = format.replace(&format!("{{{name}}}"), &format!("{{{param}}}"));
                    args.push(format!("{param}: impl std::fmt::Display"));
                }
                out += &format!(
                    "    pub fn {function}({}) -> String {{\n        format!({format:?})\n    }}\n",
                    args.join(", ")
                );
            }
        }
        out += "    /// Every key and its text, for the app's own pages.\n    pub const TABLE: &[(&str, &str)] = &[\n";
        for (key, text) in table {
            out += &format!("        ({key:?}, {text:?}),\n");
        }
        out += "    ];\n}\n";
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn areas(area: &str, lines: &str) -> BTreeMap<String, Vec<(String, String)>> {
        BTreeMap::from([(area.to_owned(), parse(lines, Path::new("a.lang")))])
    }

    #[test]
    fn writes_a_function_per_key_taking_its_names() {
        let module = module_of(&areas(
            "night",
            "too-early = おはようは {wakeFrom} から\nok = はい",
        ))
        .unwrap();
        assert!(module.contains("pub mod night {"));
        assert!(module.contains("pub fn too_early(wake_from: impl std::fmt::Display) -> String"));
        assert!(module.contains("format!(\"おはようは {wake_from} から\")"));
        assert!(module.contains("pub fn ok() -> &'static str"));
    }

    #[test]
    fn refuses_names_rust_keeps_or_that_meet() {
        for (area, lines) in [
            ("type", "a = あ"),
            ("night", "type = あ"),
            ("night", "a = {self}"),
            ("night", "wake.from = あ\nwake-from = い"),
            ("night", "a = {URL}{url}"),
        ] {
            assert!(module_of(&areas(area, lines)).is_err(), "{area}: {lines}");
        }
    }

    #[test]
    fn reads_lines_as_the_site_does() {
        let table = parse(
            "\u{feff}# c\n\na = 一行目\\n二行目 \nb = x = y",
            Path::new("a.lang"),
        );
        assert_eq!(
            table,
            vec![
                ("a".into(), "一行目\n二行目".into()),
                ("b".into(), "x = y".into())
            ]
        );
    }
}
