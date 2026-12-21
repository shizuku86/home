//! The small window of what is ringing: the app's own page (ring.html),
//! always on top, above the restriction screen too. Only its buttons end
//! the ring; closing the window does nothing.

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use windows::Win32::Foundation::HWND;

use crate::front_window;

pub const LABEL: &str = "ring";

/// Shows the window, made if needed.
pub fn show(app: &AppHandle) {
    if app.get_webview_window(LABEL).is_some() {
        return;
    }
    let built = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("ring.html".into()))
        .title(home_text::ring::title())
        .inner_size(380.0, 340.0)
        .resizable(false)
        .minimizable(false)
        .maximizable(false)
        .closable(false)
        .always_on_top(true)
        .center()
        .build();
    let window = match built {
        Ok(window) => window,
        Err(error) => {
            eprintln!("the ringing window could not be made: {error}");
            return;
        }
    };
    window.on_window_event(|event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
        }
    });
    if let Ok(handle) = window.hwnd() {
        front_window::bring(HWND(handle.0));
    }
}

/// Puts it above the other always-on-top windows (the restriction screen).
pub fn raise(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(LABEL)
        && let Ok(handle) = window.hwnd()
    {
        front_window::raise(HWND(handle.0));
    }
}

pub fn close(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(LABEL) {
        let _ = window.destroy();
    }
}
