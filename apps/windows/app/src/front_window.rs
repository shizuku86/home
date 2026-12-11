//! Brings a window of this app to the front even while another app holds
//! it (Windows lets only the app in front move the front): the input of
//! the thread in front is joined to this one for the moment of the move.
//! The Start menu and the search close when they lose the front.

use windows::Win32::Foundation::HWND;
use windows::Win32::System::Threading::{AttachThreadInput, GetCurrentThreadId};
use windows::Win32::UI::WindowsAndMessaging::{
    BringWindowToTop, GetForegroundWindow, GetWindowThreadProcessId, SetForegroundWindow,
};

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
