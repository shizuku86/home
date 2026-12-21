//! The commands of the devices' hold (制御): the site's window hands over
//! the hold it read (capabilities/site.json, only from
//! https://home.shizuku86.com), and the covering screen's 解除する frees
//! this PC (overlay.json).

use std::sync::Arc;

use tauri::State;

use crate::control_cover::{ControlAnswer, ControlCover, ControlState};

/// The hold now (none: signed out).
#[tauri::command]
pub fn control_changed(
    cover: State<'_, Arc<ControlCover>>,
    state: Option<ControlState>,
) -> ControlAnswer {
    cover.receive(state)
}

/// 解除する on the covering screen.
#[tauri::command]
pub fn control_release(cover: State<'_, Arc<ControlCover>>) {
    cover.release();
}
