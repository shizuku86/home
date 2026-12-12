//! Whether a program runs in a session, by its file name.

use windows::Win32::System::RemoteDesktop::{
    WTS_CURRENT_SERVER_HANDLE, WTS_PROCESS_INFOW, WTSEnumerateProcessesW, WTSFreeMemory,
};

/// Whether a process named `file_name` (`home-windows.exe`) runs in
/// `session`. A listing that fails says yes: starting a second app is
/// refused by the app itself anyway, but trying every 10 seconds is not
/// worth it.
pub fn runs(session: u32, file_name: &str) -> bool {
    let mut list: *mut WTS_PROCESS_INFOW = std::ptr::null_mut();
    let mut count = 0;
    // SAFETY: `list` is freed below.
    if unsafe {
        WTSEnumerateProcessesW(Some(WTS_CURRENT_SERVER_HANDLE), 0, 1, &mut list, &mut count)
    }
    .is_err()
    {
        return true;
    }
    // SAFETY: the call gave `count` entries at `list`.
    let processes = unsafe { std::slice::from_raw_parts(list, count as usize) };
    let found = processes.iter().any(|process| {
        process.SessionId == session
            // SAFETY: a name the call filled in.
            && unsafe { process.pProcessName.to_string() }
                .is_ok_and(|name| name.eq_ignore_ascii_case(file_name))
    });
    // SAFETY: allocated by the call above.
    unsafe { WTSFreeMemory(list.cast()) };
    found
}
