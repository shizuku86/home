//! The commands of the restriction screen (capabilities/overlay.json). The
//! rules decide; a refusal comes back as the text to show.

use std::sync::Arc;

use tauri::State;

use crate::night_keeper::NightKeeper;
use crate::night_view::NightView;
use crate::refusal_text::refusal_text;

#[tauri::command]
pub fn night_status(keeper: State<'_, Arc<NightKeeper>>) -> NightView {
    keeper.advance();
    let (phase, settings, now) = keeper.phase();
    NightView::of(phase, &settings, now)
}

#[tauri::command]
pub fn wake(keeper: State<'_, Arc<NightKeeper>>) -> Result<(), String> {
    keeper.wake().map_err(refusal_text)
}

#[tauri::command]
pub fn ask_unlock(
    keeper: State<'_, Arc<NightKeeper>>,
    phrase: String,
    reason: Option<String>,
) -> Result<(), String> {
    keeper.ask_unlock(&phrase, reason).map_err(refusal_text)
}

#[tauri::command]
pub fn relock(keeper: State<'_, Arc<NightKeeper>>) {
    keeper.relock();
}
