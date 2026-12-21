//! The restriction screen: one borderless, full-screen, always-on-top window
//! on each monitor while the restriction is on. Each call matches the
//! windows to the monitors there are now: a monitor plugged in gets one,
//! and a window that could not be made is tried again.

use std::collections::HashSet;

use crate::front_window;
use windows::Win32::Foundation::HWND;

use tauri::{
    AppHandle, Manager, Monitor, PhysicalPosition, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};

const PREFIX: &str = "overlay-";

/// Covers every monitor.
pub fn show(app: &AppHandle) {
    let monitors = match app.available_monitors() {
        Ok(monitors) => monitors,
        Err(error) => {
            eprintln!("the monitors could not be listed: {error}");
            return;
        }
    };
    let wanted: HashSet<String> = monitors.iter().map(label).collect();
    for (label, window) in overlays(app) {
        if !wanted.contains(&label) {
            let _ = window.destroy();
        }
    }
    for monitor in &monitors {
        if app.get_webview_window(&label(monitor)).is_none() {
            cover(app, monitor);
        }
    }
}

/// Puts every restriction screen above the taskbar again.
pub fn raise(app: &AppHandle) {
    for (_, window) in overlays(app) {
        if let Ok(handle) = window.hwnd() {
            front_window::raise(HWND(handle.0));
        }
    }
}

/// Brings the restriction screen back to the front.
pub fn focus(app: &AppHandle) {
    if let Some((_, window)) = overlays(app).into_iter().next()
        && let Ok(handle) = window.hwnd()
    {
        front_window::bring(HWND(handle.0));
    }
    raise(app);
}

/// Uncovers the monitors.
pub fn hide(app: &AppHandle) {
    for (_, window) in overlays(app) {
        let _ = window.destroy();
    }
}

fn cover(app: &AppHandle, monitor: &Monitor) {
    let built =
        WebviewWindowBuilder::new(app, label(monitor), WebviewUrl::App("index.html".into()))
            .title(home_text::night::window_title())
            .decorations(false)
            .resizable(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .visible(false)
            .build();
    let window = match built {
        Ok(window) => window,
        Err(error) => {
            eprintln!("the restriction screen could not be made: {error}");
            return;
        }
    };
    let _ = window.set_position(PhysicalPosition::new(
        monitor.position().x,
        monitor.position().y,
    ));
    // Alt+F4 and the like do not close it; `hide` destroys it.
    window.on_window_event(|event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
        }
    });
    // Full screen on the monitor it was put on: covers it to the edge, the
    // taskbar included.
    let _ = window.set_fullscreen(true);
    let _ = window.show();
    let _ = window.set_focus();
}

/// A window label for each monitor, from where the monitor is.
fn label(monitor: &Monitor) -> String {
    label_at(monitor.position().x, monitor.position().y)
}

/// `overlay-` and the position, with `m` for a minus sign (a label cannot
/// hold one there).
fn label_at(x: i32, y: i32) -> String {
    let number = |n: i32| n.to_string().replace('-', "m");
    format!("{PREFIX}{}_{}", number(x), number(y))
}

fn overlays(app: &AppHandle) -> Vec<(String, tauri::WebviewWindow)> {
    app.webview_windows()
        .into_iter()
        .filter(|(label, _)| label.starts_with(PREFIX))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn labels_each_monitor_under_the_prefix() {
        assert_eq!(label_at(0, 0), "overlay-0_0");
        assert_eq!(label_at(-1920, 120), "overlay-m1920_120");
        assert!(label_at(-1, -1).starts_with(PREFIX));
    }
}
