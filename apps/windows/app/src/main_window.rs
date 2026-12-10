//! The app's window: the site, as in a browser. Closing it keeps the app
//! in the tray; links to other sites open in the user's browser.

use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder, WindowEvent};

use crate::site::{self, Destination};

const LABEL: &str = "main";

/// Opens the window on the site.
pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let home = Url::parse(site::HOME).expect("the site's address is valid");
    let popups = app.clone();
    let window = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::External(home))
        .title("home")
        .inner_size(1200.0, 800.0)
        .min_inner_size(400.0, 500.0)
        .on_navigation(stays)
        .on_new_window(move |url, _features| {
            // A page asked for a new window: the site's own pages open in
            // this window, others in the browser.
            if stays(&url)
                && let Some(window) = popups.get_webview_window(LABEL)
            {
                let _ = window.navigate(url);
            }
            NewWindowResponse::Deny
        })
        .build()?;
    let hidden = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = hidden.hide();
        }
    });
    Ok(())
}

/// Brings the window back (from the tray, or a second launch).
pub fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(LABEL) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// Whether the window goes to `url`; another site's page is opened in the
/// browser instead.
fn stays(url: &Url) -> bool {
    match site::destination(url) {
        Destination::Inside => true,
        Destination::Browser => {
            let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
            false
        }
        Destination::Nowhere => false,
    }
}
