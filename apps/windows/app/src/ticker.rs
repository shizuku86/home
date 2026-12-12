//! Every second: brings the restriction to now, covers or uncovers the
//! monitors to match (for the night or a trial), turns the tray's 終了 on
//! or off, and rings the alarms and timers that are due.

use std::sync::Arc;
use std::thread;
use std::time::Duration;

use tauri::AppHandle;

use crate::clock_keeper::ClockKeeper;
use crate::cover_view::CoverView;
use crate::night_keeper::NightKeeper;
use crate::tray::Tray;
use crate::trial_cover::TrialCover;
use crate::{clock_ringer, foreground_watch, hook_thread, overlay, restriction_flag};

pub fn start(
    app: AppHandle,
    keeper: Arc<NightKeeper>,
    trial: Arc<TrialCover>,
    clocks: Arc<ClockKeeper>,
    tray: Tray,
) {
    thread::spawn(move || {
        loop {
            // Windows are made and closed on the main thread: made from
            // another one, they wait for it forever.
            let covered = CoverView::now(&keeper, &trial).is_covered();
            // Told every second: a message lost before the hook thread
            // was ready, or a hook that could not be set, is tried again.
            hook_thread::keyboard(covered);
            restriction_flag::set(covered);
            foreground_watch::check();
            let asleep = keeper.is_asleep();
            clock_ringer::tick(&app, &clocks);
            let handle = app.clone();
            let tray = tray.clone();
            let ringing = clocks.clone();
            let _ = app.run_on_main_thread(move || {
                tray.update(asleep);
                if covered {
                    overlay::show(&handle);
                    overlay::raise(&handle);
                } else {
                    overlay::hide(&handle);
                }
                // Above the restriction screen.
                clock_ringer::show(&handle, &ringing);
            });
            thread::sleep(Duration::from_secs(1));
        }
    });
}
