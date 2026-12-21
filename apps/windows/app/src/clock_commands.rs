//! The commands of the site's window (capabilities/site.json, which takes
//! them only from https://home.shizuku86.com): it hands over the clock it
//! decrypted, and saves in the vault the changes made here.

use std::sync::Arc;

use tauri::State;

use crate::clock;
use crate::clock_keeper::ClockKeeper;
use crate::clock_snapshot::{ClockAction, ClockSnapshot, LONGEST_ID, MOST_ITEMS};

/// The clock now (none: signed out); gives back the changes made here
/// that are still to be saved.
#[tauri::command]
pub fn clock_changed(
    keeper: State<'_, Arc<ClockKeeper>>,
    snapshot: Option<ClockSnapshot>,
) -> Vec<ClockAction> {
    keeper.receive(snapshot, clock::now_millis())
}

/// These changes are saved in the vault. Too many ids, or too long, are
/// refused.
#[tauri::command]
pub fn clock_actions_done(keeper: State<'_, Arc<ClockKeeper>>, ids: Vec<String>) {
    if ids.len() <= MOST_ITEMS && ids.iter().all(|id| id.len() <= LONGEST_ID) {
        keeper.actions_done(&ids);
    }
}

#[cfg(test)]
mod tests {
    use serde_json::Value;

    fn capability(text: &str) -> Value {
        serde_json::from_str(text).unwrap()
    }

    #[test]
    fn only_the_site_over_https_may_hand_over_the_clock() {
        let site = capability(include_str!("../capabilities/site.json"));
        assert_eq!(site["windows"], serde_json::json!(["main"]));
        assert_eq!(
            site["remote"]["urls"],
            serde_json::json!(["https://home.shizuku86.com/*"])
        );
        assert_eq!(
            site["permissions"],
            serde_json::json!([
                "allow-clock-changed",
                "allow-clock-actions-done",
                "allow-sleep-changed",
                "allow-pending-events",
                "allow-events-seen",
                "allow-night-settings-changed",
                "allow-control-changed"
            ])
        );
        // The app's own pages take nothing from a remote page.
        for own in [
            include_str!("../capabilities/overlay.json"),
            include_str!("../capabilities/ring.json"),
        ] {
            let own = capability(own);
            assert!(own.get("remote").is_none());
            let permissions = own["permissions"].as_array().unwrap();
            assert!(!permissions.iter().any(|p| {
                ["clock", "sleep", "control-changed"]
                    .iter()
                    .any(|word| p.as_str().unwrap().contains(word))
            }));
        }
    }
}
