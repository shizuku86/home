//! While restricted, a window of another app that comes to the front is
//! minimized and the restriction screen is brought back. Processes are never
//! ended, so no work is lost.

use std::sync::OnceLock;

use tauri::AppHandle;
use windows::Win32::Foundation::HWND;
use windows::Win32::UI::Accessibility::HWINEVENTHOOK;
use windows::Win32::UI::WindowsAndMessaging::{
    GetClassNameW, GetForegroundWindow, GetWindowThreadProcessId, SW_MINIMIZE, ShowWindowAsync,
};

use crate::{overlay, restriction_flag};

static APP: OnceLock<AppHandle> = OnceLock::new();

/// The window itself, not a part inside it.
const OBJID_WINDOW: i32 = 0;

/// Windows of the desktop and the taskbar: not minimized, only covered.
const SHELL: &[&str] = &[
    "Progman",
    "WorkerW",
    "Shell_TrayWnd",
    "Shell_SecondaryTrayWnd",
];

/// Lets the hook reach the app.
pub fn remember(app: AppHandle) {
    let _ = APP.set(app);
}

/// The hook on `EVENT_SYSTEM_FOREGROUND`.
pub unsafe extern "system" fn on_foreground(
    _hook: HWINEVENTHOOK,
    _event: u32,
    window: HWND,
    object: i32,
    _child: i32,
    _thread: u32,
    _time: u32,
) {
    if object == OBJID_WINDOW {
        pull_back(window);
    }
}

/// Checks the window in front now: the ticker calls it every second, for
/// what the hook missed (a window that came to the front before the
/// restriction screen, or one that took it back).
pub fn check() {
    // SAFETY: no arguments.
    pull_back(unsafe { GetForegroundWindow() });
}

/// While restricted, minimizes a window of another app in front, and brings
/// the restriction screen back.
fn pull_back(window: HWND) {
    if !restriction_flag::is_on() || window.is_invalid() {
        return;
    }
    let mut process = 0;
    // SAFETY: `process` lives across the call.
    unsafe { GetWindowThreadProcessId(window, Some(&mut process)) };
    if process == std::process::id() {
        return;
    }
    if !is_shell(window) {
        // SAFETY: asks the window's own thread to minimize it; no waiting.
        let _ = unsafe { ShowWindowAsync(window, SW_MINIMIZE) };
    }
    if let Some(app) = APP.get() {
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || overlay::focus(&handle));
    }
}

/// Covers the taskbar again a moment after a stopped key: the Windows key
/// raises it even when the key itself is stopped.
pub fn raise_soon() {
    if let Some(app) = APP.get() {
        let app = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(250));
            let handle = app.clone();
            let _ = app.run_on_main_thread(move || overlay::raise(&handle));
        });
    }
}

fn is_shell(window: HWND) -> bool {
    let mut name = [0u16; 64];
    // SAFETY: `name` is large enough for the length passed.
    let length = unsafe { GetClassNameW(window, &mut name) };
    let name = String::from_utf16_lossy(&name[..length.max(0) as usize]);
    SHELL.contains(&name.as_str())
}
