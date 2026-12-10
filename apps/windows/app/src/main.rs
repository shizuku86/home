//! The Windows app of home.shizuku86.com (docs/windows-app-design.md): the
//! site in a window, kept in the tray. The night restriction comes later.

// No console window in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod main_window;
mod site;
mod tray;

fn main() {
    tauri::Builder::default()
        // A second launch brings the running app's window back.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            main_window::show(app)
        }))
        .setup(|app| {
            main_window::create(app.handle())?;
            tray::create(app.handle())?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("the app could not start");
}
