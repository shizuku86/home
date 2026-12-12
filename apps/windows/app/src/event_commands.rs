//! The commands of the site's window for the night's events
//! (capabilities/site.json, only from https://home.shizuku86.com): it
//! takes the events kept on this PC, writes them to the sleep records
//! (encrypted, a record each, the event's id as the record's), and says
//! which of the checked ids the records have (docs/windows-app-design.md
//! 7).

use std::sync::Arc;

use home_night::event_log::Pending;
use tauri::State;

use crate::night_keeper::NightKeeper;

/// The events to write, and the ids to check.
#[tauri::command]
pub fn pending_events(keeper: State<'_, Arc<NightKeeper>>) -> Pending {
    keeper.pending_events()
}

/// Of the ids handed over (`checked`, and the events), the ones the sleep
/// records have.
#[tauri::command]
pub fn events_seen(keeper: State<'_, Arc<NightKeeper>>, checked: Vec<String>, held: Vec<String>) {
    keeper.events_seen(checked, held);
}
