//! Every second: brings the restriction to now, covers or uncovers the
//! monitors to match, turns the tray's 終了 on or off, and rings the
//! alarms and timers that are due.

use std::sync::Arc;
use std::thread;
use std::time::Duration;

use tauri::AppHandle;

use crate::clock_keeper::ClockKeeper;
use crate::night_keeper::NightKeeper;
use crate::night_view::NightView;
use crate::tray::Tray;
use crate::{clock_ringer, foreground_watch, hook_thread, overlay, restriction_flag};

pub fn start(app: AppHandle, keeper: Arc<NightKeeper>, clocks: Arc<ClockKeeper>, tray: Tray) {
    thread::spawn(move || {
        loop {
            keeper.advance();
            let (phase, settings, now) = keeper.phase();
            // Windows are made and closed on the main thread: made from
            // another one, they wait for it forever.
            let restricted = NightView::of(phase, &settings, now).is_restricted();
            // Told every second: a message lost before the hook thread
            // was ready, or a hook that could not be set, is tried again.
            hook_thread::keyboard(restricted);
            restriction_flag::set(restricted);
            foreground_watch::check();
            let asleep = keeper.is_asleep();
            clock_ringer::tick(&app, &clocks);
            let handle = app.clone();
            let tray = tray.clone();
            let ringing = clocks.clone();
            let _ = app.run_on_main_thread(move || {
                tray.update(asleep);
                if restricted {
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
