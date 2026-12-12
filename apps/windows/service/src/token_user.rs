//! The user of a token, as a SID string (`S-1-5-21-…`).

use windows::Win32::Foundation::{HANDLE, HLOCAL, LocalFree};
use windows::Win32::Security::Authorization::ConvertSidToStringSidW;
use windows::Win32::Security::{GetTokenInformation, TOKEN_QUERY, TOKEN_USER, TokenUser};
use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};
use windows::core::PWSTR;

/// The user `token` belongs to.
pub fn sid_of(token: HANDLE) -> Option<String> {
    let mut length = 0;
    // SAFETY: asks only for the length needed (the call fails by design).
    let _ = unsafe { GetTokenInformation(token, TokenUser, None, 0, &mut length) };
    if length == 0 {
        return None;
    }
    // u64 for TOKEN_USER's alignment.
    let mut buffer = vec![0u64; (length as usize).div_ceil(8)];
    // SAFETY: `buffer` holds `length` bytes.
    unsafe {
        GetTokenInformation(
            token,
            TokenUser,
            Some(buffer.as_mut_ptr().cast()),
            length,
            &mut length,
        )
    }
    .ok()?;
    // SAFETY: filled with a TOKEN_USER above.
    let sid = unsafe { (*buffer.as_ptr().cast::<TOKEN_USER>()).User.Sid };
    let mut text = PWSTR::null();
    // SAFETY: `sid` points into `buffer`, alive across the call.
    unsafe { ConvertSidToStringSidW(sid, &mut text) }.ok()?;
    // SAFETY: a string the call allocated, freed once read.
    let sid = unsafe { text.to_string() }.ok();
    unsafe { LocalFree(Some(HLOCAL(text.0.cast()))) };
    sid
}

/// The user running this program.
pub fn current() -> Option<String> {
    let mut token = HANDLE::default();
    // SAFETY: `token` is closed below.
    unsafe { OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) }.ok()?;
    let sid = sid_of(token);
    // SAFETY: opened above.
    let _ = unsafe { windows::Win32::Foundation::CloseHandle(token) };
    sid
}
