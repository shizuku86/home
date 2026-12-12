//! The command of the site's window for the sleep records
//! (capabilities/site.json, only from https://home.shizuku86.com): it
//! hands over the newest record it decrypted. Nothing here lifts the
//! restriction directly: おはよう goes through the rules.

use std::sync::Arc;

use tauri::State;

use crate::clock;
use crate::night_keeper::NightKeeper;
use crate::sleep_link::SleepLink;
use crate::sleep_state::SleepState;

/// The sleep now (none: signed out).
#[tauri::command]
pub fn sleep_changed(
    link: State<'_, Arc<SleepLink>>,
    keeper: State<'_, Arc<NightKeeper>>,
    state: Option<SleepState>,
) {
    link.receive(&keeper, state, clock::now_millis());
}
