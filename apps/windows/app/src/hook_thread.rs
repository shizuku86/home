//! The thread of the hooks, with the message loop they need. The foreground
//! watch is set once and acts only while restricted (`restriction_flag`).
//! The keyboard hook is there only while restricted, so no key is looked at
//! otherwise.

use std::sync::atomic::{AtomicU32, Ordering};
use std::thread;

use tauri::AppHandle;
use windows::Win32::Foundation::{LPARAM, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Threading::GetCurrentThreadId;
use windows::Win32::UI::Accessibility::SetWinEventHook;
use windows::Win32::UI::WindowsAndMessaging::{
    DispatchMessageW, EVENT_SYSTEM_FOREGROUND, GetMessageW, HHOOK, MSG, PM_NOREMOVE, PeekMessageW,
    PostThreadMessageW, SetWindowsHookExW, TranslateMessage, UnhookWindowsHookEx, WH_KEYBOARD_LL,
    WINEVENT_OUTOFCONTEXT, WINEVENT_SKIPOWNPROCESS, WM_APP,
};

use crate::{foreground_watch, key_block};

/// The message that sets (1) or removes (0) the keyboard hook.
const KEYBOARD: u32 = WM_APP + 1;

static THREAD: AtomicU32 = AtomicU32::new(0);

pub fn start(app: AppHandle) {
    foreground_watch::remember(app);
    thread::spawn(|| {
        // SAFETY: the hooks are set and removed on this thread, which runs
        // the message loop they need until the app ends.
        unsafe {
            let mut message = MSG::default();
            // Makes the thread's message queue before others post to it.
            let _ = PeekMessageW(&mut message, None, 0, 0, PM_NOREMOVE);
            THREAD.store(GetCurrentThreadId(), Ordering::Release);
            let watch = SetWinEventHook(
                EVENT_SYSTEM_FOREGROUND,
                EVENT_SYSTEM_FOREGROUND,
                None,
                Some(foreground_watch::on_foreground),
                0,
                0,
                WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS,
            );
            if watch.is_invalid() {
                eprintln!("the foreground watch could not be set");
            }
            let mut keyboard: Option<HHOOK> = None;
            while GetMessageW(&mut message, None, 0, 0).as_bool() {
                if message.hwnd.is_invalid() && message.message == KEYBOARD {
                    keyboard = set_keyboard(keyboard, message.wParam.0 == 1);
                    continue;
                }
                let _ = TranslateMessage(&message);
                DispatchMessageW(&message);
            }
        }
    });
}

/// Sets the keyboard hook while restricted and removes it after. Called
/// every second.
pub fn keyboard(on: bool) {
    let thread = THREAD.load(Ordering::Acquire);
    if thread != 0 {
        // SAFETY: posts to the hook thread's queue; no pointers.
        let _ = unsafe { PostThreadMessageW(thread, KEYBOARD, WPARAM(usize::from(on)), LPARAM(0)) };
    }
}

/// SAFETY: called on the hook thread only.
///
/// While restricted, the hook is set again every second, the new one before
/// the old one is removed: the hook set last is asked first, and hooks set
/// after this one (the web view's own while full screen, PowerToys) took
/// the Windows key and Ctrl+Esc before it.
unsafe fn set_keyboard(hook: Option<HHOOK>, on: bool) -> Option<HHOOK> {
    if !on {
        if let Some(hook) = hook {
            let _ = unsafe { UnhookWindowsHookEx(hook) };
        }
        return None;
    }
    let module = unsafe { GetModuleHandleW(None) }.ok().map(Into::into);
    match unsafe { SetWindowsHookExW(WH_KEYBOARD_LL, Some(key_block::on_key), module, 0) } {
        Ok(new) => {
            if let Some(old) = hook {
                let _ = unsafe { UnhookWindowsHookEx(old) };
            }
            Some(new)
        }
        Err(error) => {
            eprintln!("the keyboard hook could not be set: {error}");
            hook
        }
    }
}
