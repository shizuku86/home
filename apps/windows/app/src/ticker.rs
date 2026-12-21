//! Every second: brings the restriction to now, covers or uncovers the
//! monitors to match (for the night, the hold or a trial), turns the tray's 終了 on
//! or off (asking the service every 10 seconds), and rings the alarms,
//! timers and the wake alarm that are due.

use std::sync::Arc;
use std::thread;
use std::time::Duration;

use tauri::AppHandle;

use crate::clock_keeper::ClockKeeper;
use crate::control_cover::ControlCover;
use crate::cover_view::CoverView;
use crate::night_keeper::NightKeeper;
use crate::tray::Tray;
use crate::trial_cover::TrialCover;
use crate::{
    clock_ringer, foreground_watch, hook_thread, overlay, restriction_flag, service_presence,
};

pub fn start(
    app: AppHandle,
    keeper: Arc<NightKeeper>,
    trial: Arc<TrialCover>,
    control: Arc<ControlCover>,
    clocks: Arc<ClockKeeper>,
    tray: Tray,
) {
    thread::spawn(move || {
        let mut kept = false;
        for second in 0u64.. {
            // The service is asked about every 10 seconds.
            if second % 10 == 0 {
                let presence = service_presence::now();
                kept = presence == service_presence::Presence::Running;
                keeper.set_service(presence != service_presence::Presence::Missing);
            }
            // Windows are made and closed on the main thread: made from
            // another one, they wait for it forever.
            // Read once: a slow service holds up the second only once.
            keeper.advance();
            let night = keeper.status();
            let covered = CoverView::of(&night, &trial, &control).is_covered();
            // Told every second: a message lost before the hook thread
            // was ready, or a hook that could not be set, is tried again.
            hook_thread::keyboard(covered);
            restriction_flag::set(covered);
            foreground_watch::check();
            let asleep = night.is_asleep();
            clock_ringer::tick(&app, &clocks, night.wake);
            let handle = app.clone();
            let tray = tray.clone();
            let ringing = clocks.clone();
            let _ = app.run_on_main_thread(move || {
                tray.update(asleep, kept);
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
