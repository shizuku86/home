//! Listing the app's commands here makes Tauri require a capability for
//! each: the restriction screen's (capabilities/overlay.json) and the
//! ringing window's (ring.json) are the app's own pages; the site's window
//! may only hand over the clock, the sleep and the night settings, and
//! only from the site
//! (site.json).

const COMMANDS: &[&str] = &[
    "cover_status",
    "end_trial",
    "wake",
    "ask_unlock",
    "relock",
    "ring_status",
    "ring_stop",
    "ring_snooze",
    "ring_extend",
    "ring_wake",
    "clock_changed",
    "clock_actions_done",
    "sleep_changed",
    "pending_events",
    "events_seen",
    "night_settings_changed",
];

fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(COMMANDS)),
    )
    .expect("the app's build information could not be written");
}
