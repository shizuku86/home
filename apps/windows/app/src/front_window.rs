//! Brings a window of this app to the front even while another app holds
//! it (Windows lets only the app in front move the front): the input of
//! the thread in front is joined to this one for the moment of the move.
//! The Start menu and the search close when they lose the front.

use windows::Win32::Foundation::HWND;
use windows::Win32::System::Threading::{AttachThreadInput, GetCurrentThreadId};
use windows::Win32::UI::WindowsAndMessaging::{
    BringWindowToTop, GetForegroundWindow, GetWindowThreadProcessId, HWND_TOPMOST, SWP_NOACTIVATE,
    SWP_NOMOVE, SWP_NOSIZE, SetForegroundWindow, SetWindowPos,
};

/// Puts a window above the other always-on-top ones (the taskbar the
/// Windows key raises), without taking the keyboard.
pub fn raise(window: HWND) {
    // SAFETY: a plain call on a window handle.
    let _ = unsafe {
        SetWindowPos(
            window,
            Some(HWND_TOPMOST),
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
        )
    };
}

pub fn bring(window: HWND) {
    // SAFETY: plain calls on window handles; the threads are joined only
    // for the move and parted after it.
    unsafe {
        let own = GetCurrentThreadId();
        let front = GetWindowThreadProcessId(GetForegroundWindow(), None);
        let joined = front != 0 && front != own && AttachThreadInput(own, front, true).as_bool();
        let _ = BringWindowToTop(window);
        let _ = SetForegroundWindow(window);
        if joined {
            let _ = AttachThreadInput(own, front, false);
        }
    }
}
