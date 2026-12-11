//! Only the restriction screen (the app's own page) may call the app's
//! commands: listing them here makes Tauri require a capability for each
//! (capabilities/overlay.json). The site's window has none.

const COMMANDS: &[&str] = &["night_status", "wake", "ask_unlock", "relock"];

fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(COMMANDS)),
    )
    .expect("the app's build information could not be written");
}
