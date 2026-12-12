//! The Windows app of home.shizuku86.com (docs/windows-app-design.md): the
//! site in a window, kept in the tray, the night restriction, and the
//! alarms and timers rung with every window closed.

// No console window in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod alarm_rules;
mod chime_player;
mod chime_wave;
mod clock;
mod clock_commands;
mod clock_keeper;
mod clock_ringer;
mod clock_snapshot;
mod foreground_watch;
mod front_window;
mod hook_thread;
mod key_block;
mod main_window;
mod night_keeper;
mod night_view;
mod overlay;
mod overlay_commands;
mod refusal_text;
mod restriction_flag;
mod ring;
mod ring_commands;
mod ring_view;
mod ring_window;
mod sealed_file;
mod site;
mod ticker;
mod tray;

use std::fs;
use std::sync::Arc;

use tauri::{Manager, RunEvent};

use clock_keeper::ClockKeeper;
use night_keeper::NightKeeper;

fn main() {
    tauri::Builder::default()
        // A second launch brings the running app's window back.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            main_window::show(app)
        }))
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            overlay_commands::night_status,
            overlay_commands::wake,
            overlay_commands::ask_unlock,
            overlay_commands::relock,
            ring_commands::ring_status,
            ring_commands::ring_stop,
            ring_commands::ring_snooze,
            ring_commands::ring_extend,
            clock_commands::clock_changed,
            clock_commands::clock_actions_done,
        ])
        .setup(|app| {
            let folder = app.path().app_local_data_dir()?;
            fs::create_dir_all(&folder)?;
            let keeper = Arc::new(NightKeeper::open(&folder));
            app.manage(keeper.clone());
            let clocks = Arc::new(ClockKeeper::open(&folder));
            app.manage(clocks.clone());
            main_window::create(app.handle())?;
            let tray = tray::create(app.handle())?;
            hook_thread::start(app.handle().clone());
            ticker::start(app.handle().clone(), keeper, clocks, tray);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("the app could not start")
        .run(|app, event| {
            // The app does not quit while the restriction is on or lifted
            // for an emergency unlock (signing out still ends it).
            if let RunEvent::ExitRequested { api, .. } = event
                && app.state::<Arc<NightKeeper>>().is_asleep()
            {
                api.prevent_exit();
            }
        });
}
