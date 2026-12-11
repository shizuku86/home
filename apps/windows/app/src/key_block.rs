//! While restricted, the keys that move to the windows behind the
//! restriction screen do nothing: the Windows keys, Alt+Tab, Alt+Esc,
//! Ctrl+Esc, Ctrl+Shift+Esc (Task Manager) and Alt+F4. Ctrl+Alt+Del and
//! Win+L belong to Windows and cannot be stopped.

use windows::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_CONTROL};
use windows::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, HC_ACTION, KBDLLHOOKSTRUCT, LLKHF_ALTDOWN,
};

use crate::restriction_flag;

const TAB: u32 = 0x09;
const ESCAPE: u32 = 0x1B;
const LEFT_WINDOWS: u32 = 0x5B;
const RIGHT_WINDOWS: u32 = 0x5C;
const F4: u32 = 0x73;

/// Whether a key, with Alt or Ctrl held, is stopped while restricted.
pub fn blocks(key: u32, alt: bool, ctrl: bool) -> bool {
    match key {
        LEFT_WINDOWS | RIGHT_WINDOWS => true,
        TAB | F4 => alt,
        ESCAPE => alt || ctrl,
        _ => false,
    }
}

/// The low-level keyboard hook (`WH_KEYBOARD_LL`).
pub unsafe extern "system" fn on_key(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    {
        let i = unsafe { &*(lparam.0 as *const KBDLLHOOKSTRUCT) };
        eprintln!(
            std::time::SystemTime::now(),
            i.vkCode,
            i.flags.0,
            restriction_flag::is_on()
        );
    }
    if code == HC_ACTION as i32 && restriction_flag::is_on() {
        // SAFETY: for HC_ACTION, lparam points to the key's KBDLLHOOKSTRUCT.
        let info = unsafe { &*(lparam.0 as *const KBDLLHOOKSTRUCT) };
        let alt = info.flags.0 & LLKHF_ALTDOWN.0 != 0;
        // SAFETY: reads the key's state; no pointers.
        let ctrl = unsafe { GetAsyncKeyState(i32::from(VK_CONTROL.0)) } < 0;
        eprintln!(info.vkCode, info.flags.0, wparam.0);
        if blocks(info.vkCode, alt, ctrl) {
            return LRESULT(1);
        }
    }
    // SAFETY: passes the event on, as every hook must.
    unsafe { CallNextHookEx(None, code, wparam, lparam) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stops_the_keys_that_leave_the_screen() {
        assert!(blocks(LEFT_WINDOWS, false, false));
        assert!(blocks(RIGHT_WINDOWS, false, false));
        assert!(blocks(TAB, true, false));
        assert!(blocks(F4, true, false));
        assert!(blocks(ESCAPE, true, false));
        assert!(blocks(ESCAPE, false, true));
    }

    #[test]
    fn lets_typing_through() {
        assert!(!blocks(TAB, false, false));
        assert!(!blocks(ESCAPE, false, false));
        assert!(!blocks(F4, false, false));
        assert!(!blocks(u32::from(b'A'), false, true));
        assert!(!blocks(0x0D, true, false));
    }
}
