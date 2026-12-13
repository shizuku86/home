//! The commands of the ringing window (capabilities/ring.json).

use std::sync::Arc;

use tauri::{AppHandle, State};

use crate::clock_keeper::ClockKeeper;
use crate::night_error::NightError;
use crate::night_keeper::NightKeeper;
use crate::ring_view::RingView;
use crate::{clock, clock_ringer};

#[tauri::command]
pub fn ring_status(keeper: State<'_, Arc<ClockKeeper>>) -> Option<RingView> {
    let now = clock::now_millis();
    keeper.first().map(|ring| RingView::of(&ring, now))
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

/// おはよう, from the wake alarm: ends the night like the restriction
/// screen's button, and with it the wake alarm. A refusal (before the
/// wake time) comes back as the text to show.
#[tauri::command]
pub fn ring_wake(
    app: AppHandle,
    keeper: State<'_, Arc<ClockKeeper>>,
    night: State<'_, Arc<NightKeeper>>,
    key: String,
) -> Result<(), String> {
    night.wake().map_err(NightError::text)?;
    keeper.stop(&key);
    clock_ringer::refresh(&app, &keeper);
    Ok(())
}
