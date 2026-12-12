//! The commands of the ringing window (capabilities/ring.json).

use std::sync::Arc;

use tauri::{AppHandle, State};

use crate::clock_keeper::ClockKeeper;
use crate::ring_view::RingView;
use crate::{clock, clock_ringer};

#[tauri::command]
pub fn ring_status(keeper: State<'_, Arc<ClockKeeper>>) -> Option<RingView> {
    keeper.first().as_ref().map(RingView::of)
}

#[tauri::command]
pub fn ring_stop(app: AppHandle, keeper: State<'_, Arc<ClockKeeper>>, key: String) {
    keeper.stop(&key);
    clock_ringer::refresh(&app, &keeper);
}

#[tauri::command]
pub fn ring_snooze(app: AppHandle, keeper: State<'_, Arc<ClockKeeper>>, key: String) {
    keeper.snooze(&key, clock::now_millis());
    clock_ringer::refresh(&app, &keeper);
}

#[tauri::command]
pub fn ring_extend(app: AppHandle, keeper: State<'_, Arc<ClockKeeper>>, key: String) {
    keeper.extend(&key, clock::now_millis());
    clock_ringer::refresh(&app, &keeper);
}
