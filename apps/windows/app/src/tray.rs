//! The app's icon in the tray: the window comes back from it, and おやすみ,
//! 制限に戻す and the trial covers are on its menu. 終了 is off while the
//! restriction is on or lifted for an emergency unlock, and while the
//! service keeps the app running (`Tray::update`).

use std::sync::Arc;
use std::time::Instant;

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Wry};

use crate::main_window;
use crate::night_keeper::NightKeeper;
use crate::trial_cover::TrialCover;

/// The tray's menu items that change with the restriction.
#[derive(Clone)]
pub struct Tray {
    quit: MenuItem<Wry>,
}

impl Tray {
    /// Turns 終了 off while the app may not quit, or while the service
    /// would start it again at once.
    pub fn update(&self, asleep: bool, kept: bool) {
        let _ = self.quit.set_enabled(!asleep && !kept);
    }
}

/// Puts the icon in the tray.
pub fn create(app: &AppHandle) -> tauri::Result<Tray> {
    let open = MenuItem::with_id(app, "open", "開く", true, None::<&str>)?;
    let sleep = MenuItem::with_id(app, "sleep", "おやすみ", true, None::<&str>)?;
    let relock = MenuItem::with_id(
        app,
        "relock",
        "緊急解除を終えて制限に戻す",
        true,
        None::<&str>,
    )?;
    let trial_short = MenuItem::with_id(
        app,
        "trial-1",
        "試しに覆う（1分。記録しない）",
        true,
        None::<&str>,
    )?;
    let trial_long = MenuItem::with_id(
        app,
        "trial-5",
        "試しに覆う（5分。記録しない）",
        true,
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(app, "quit", "終了", true, None::<&str>)?;
    let line = PredefinedMenuItem::separator(app)?;
    let trial_line = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(
        app,
        &[
            &open,
            &sleep,
            &relock,
            &trial_line,
            &trial_short,
            &trial_long,
            &line,
            &quit,
        ],
    )?;
    let mut tray = TrayIconBuilder::with_id("main")
        .tooltip("home")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => main_window::show(app),
            "sleep" => app.state::<Arc<NightKeeper>>().sleep(),
            "relock" => app.state::<Arc<NightKeeper>>().relock(),
            "trial-1" => app.state::<Arc<TrialCover>>().start(1, Instant::now()),
            "trial-5" => app.state::<Arc<TrialCover>>().start(5, Instant::now()),
            "quit" if !app.state::<Arc<NightKeeper>>().is_asleep() => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                main_window::show(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(Tray { quit })
}
