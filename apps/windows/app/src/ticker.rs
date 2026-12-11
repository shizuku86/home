//! Every second: brings the restriction to now, and covers or uncovers the
//! monitors to match.

use std::sync::Arc;
use std::thread;
use std::time::Duration;

use tauri::AppHandle;

use crate::night_keeper::NightKeeper;
use crate::night_view::NightView;
use crate::overlay;

pub fn start(app: AppHandle, keeper: Arc<NightKeeper>) {
    thread::spawn(move || {
        loop {
            keeper.advance();
            let (phase, settings, now) = keeper.phase();
            // Windows are made and closed on the main thread: made from
            // another one, they wait for it forever.
            let restricted = NightView::of(phase, &settings, now).is_restricted();
            let handle = app.clone();
            let _ = app.run_on_main_thread(move || {
                if restricted {
                    overlay::show(&handle);
                } else {
                    overlay::hide(&handle);
                }
            });
            thread::sleep(Duration::from_secs(1));
        }
    });
}
