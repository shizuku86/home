//! The words of the app's own pages (overlay/page-text.js): the restriction
//! screen's and the ringing window's, from text/ja/windows/*.lang.

use std::collections::HashMap;

/// The page's words by key; only the app's own pages are given theirs.
#[tauri::command]
pub fn page_text(area: &str) -> Result<HashMap<&'static str, &'static str>, String> {
    let table = match area {
        "overlay" => home_text::overlay::TABLE,
        "ring" => home_text::ring::TABLE,
        _ => return Err(format!("no words for {area}")),
    };
    Ok(table.iter().copied().collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gives_each_page_its_words_and_no_other() {
        let overlay = page_text("overlay").unwrap();
        assert_eq!(overlay["control.release"], "解除する");
        assert_eq!(page_text("ring").unwrap()["stop"], "止める");
        assert!(page_text("tray").is_err());
    }
}
