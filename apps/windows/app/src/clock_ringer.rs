//! Every second: finds what is due in the kept clock, tells it with a
//! Windows notification, and shows the ringing window and plays its sound
//! while something rings.

use std::sync::Arc;

use home_restriction::WakeTime;
use tauri::AppHandle;
use tauri_plugin_notification::NotificationExt;

use crate::clock;
use crate::clock_keeper::ClockKeeper;
use crate::{chime_player, ring_window};

/// `wake`: the wake time of the sleep on, for the wake alarm.
pub fn tick(app: &AppHandle, keeper: &ClockKeeper, wake: Option<WakeTime>) {
    let tick = keeper.tick(clock::now_millis(), wake);
    for notice in tick.notices {
        let _ = app
            .notification()
            .builder()
            .title(notice.title)
            .body(notice.body)
            .show();
    }
    sound(tick.first.as_ref().map(|ring| ring.sound.as_str()));
}

/// After a press in the ringing window: the next sound at once, and the
/// window matched soon after (not inside the press it answers).
pub fn refresh(app: &AppHandle, keeper: &Arc<ClockKeeper>) {
    sound(keeper.first().as_ref().map(|ring| ring.sound.as_str()));
    let handle = app.clone();
    let keeper = keeper.clone();
    let _ = app.run_on_main_thread(move || show(&handle, &keeper));
}

fn sound(playing: Option<&str>) {
    match playing {
        Some(sound) => chime_player::play(sound),
        None => chime_player::stop(),
    }
}

/// Matches the window to what rings; run on the main thread.
pub fn show(app: &AppHandle, keeper: &ClockKeeper) {
    if keeper.first().is_some() {
        ring_window::show(app);
        ring_window::raise(app);
    } else {
        ring_window::close(app);
    }
}
