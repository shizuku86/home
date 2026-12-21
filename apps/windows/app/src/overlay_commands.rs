//! The commands of the restriction screen (capabilities/overlay.json). The
//! rules decide; a refusal comes back as the text to show.

use std::sync::Arc;

use tauri::State;

use crate::control_cover::ControlCover;
use crate::cover_view::CoverView;
use crate::night_error::NightError;
use crate::night_keeper::NightKeeper;
use crate::trial_cover::TrialCover;

#[tauri::command]
pub fn cover_status(
    keeper: State<'_, Arc<NightKeeper>>,
    trial: State<'_, Arc<TrialCover>>,
    control: State<'_, Arc<ControlCover>>,
) -> CoverView {
    CoverView::now(&keeper, &trial, &control)
}

/// 試しを終える. It ends only a trial: the night stays as it is.
#[tauri::command]
pub fn end_trial(trial: State<'_, Arc<TrialCover>>) {
    trial.end();
}

#[tauri::command]
pub fn wake(keeper: State<'_, Arc<NightKeeper>>) -> Result<(), String> {
    keeper.wake().map_err(NightError::text)
}

#[tauri::command]
pub fn ask_unlock(
    keeper: State<'_, Arc<NightKeeper>>,
    phrase: String,
    reason: Option<String>,
) -> Result<(), String> {
    keeper.ask_unlock(&phrase, reason).map_err(NightError::text)
}

#[tauri::command]
pub fn relock(keeper: State<'_, Arc<NightKeeper>>) {
    keeper.relock();
}
