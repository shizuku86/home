//! Every second: brings the restriction to now, covers or uncovers the
//! monitors to match, and turns the tray's 終了 on or off.

use std::sync::Arc;
use std::thread;
use std::time::Duration;

use tauri::AppHandle;

use crate::night_keeper::NightKeeper;
use crate::night_view::NightView;
use crate::tray::Tray;
use crate::{foreground_watch, hook_thread, overlay, restriction_flag};

pub fn start(app: AppHandle, keeper: Arc<NightKeeper>, tray: Tray) {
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
            let handle = app.clone();
            let tray = tray.clone();
            let _ = app.run_on_main_thread(move || {
                tray.update(asleep);
                if restricted {
                    overlay::show(&handle);
                    overlay::raise(&handle);
                } else {
                    overlay::hide(&handle);
                }
            });
            thread::sleep(Duration::from_secs(1));
        }
    });
}
