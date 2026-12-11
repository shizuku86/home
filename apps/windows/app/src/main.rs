//! The Windows app of home.shizuku86.com (docs/windows-app-design.md): the
//! site in a window, kept in the tray, and the night restriction.

// No console window in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod clock;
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
mod site;
mod ticker;
mod tray;

use std::fs;
use std::sync::Arc;

use tauri::{Manager, RunEvent};

use night_keeper::NightKeeper;

fn main() {
    tauri::Builder::default()
        // A second launch brings the running app's window back.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            main_window::show(app)
        }))
        .invoke_handler(tauri::generate_handler![
            overlay_commands::night_status,
            overlay_commands::wake,
            overlay_commands::ask_unlock,
            overlay_commands::relock,
        ])
        .setup(|app| {
            let folder = app.path().app_local_data_dir()?;
            fs::create_dir_all(&folder)?;
            let keeper = Arc::new(NightKeeper::open(&folder));
            app.manage(keeper.clone());
            main_window::create(app.handle())?;
            let tray = tray::create(app.handle())?;
            hook_thread::start(app.handle().clone());
            ticker::start(app.handle().clone(), keeper, tray);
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
