//! The restriction screen: one borderless, always-on-top window on each
//! monitor, made when the restriction starts and closed when it ends.

use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder, WindowEvent};

const PREFIX: &str = "overlay-";

/// Covers every monitor, if not covered yet.
pub fn show(app: &AppHandle) {
    if shown(app) {
        return;
    }
    let monitors = match app.available_monitors() {
        Ok(monitors) => monitors,
        Err(error) => {
            eprintln!("the monitors could not be listed: {error}");
            return;
        }
    };
    for (index, monitor) in monitors.iter().enumerate() {
        let label = format!("{PREFIX}{index}");
        let built = WebviewWindowBuilder::new(app, &label, WebviewUrl::App("index.html".into()))
            .title("おやすみ中")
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
                continue;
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
        // Full screen on the monitor it was put on: covers it to the edge,
        // the taskbar included.
        let _ = window.set_fullscreen(true);
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// Uncovers the monitors.
pub fn hide(app: &AppHandle) {
    for (label, window) in app.webview_windows() {
        if label.starts_with(PREFIX) {
            let _ = window.destroy();
        }
    }
}

fn shown(app: &AppHandle) -> bool {
    app.webview_windows()
        .keys()
        .any(|label| label.starts_with(PREFIX))
}
