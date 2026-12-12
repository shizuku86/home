//! Who is on the other end of the pipe: the service takes requests only
//! from the user who installed it (the pipe's access says so too).

use windows::Win32::Foundation::{CloseHandle, HANDLE};
use windows::Win32::Security::{RevertToSelf, TOKEN_QUERY};
use windows::Win32::System::Pipes::ImpersonateNamedPipeClient;
use windows::Win32::System::Threading::{GetCurrentThread, OpenThreadToken};

use home_night::token_user;

pub fn is_user(pipe: HANDLE, user: &str) -> bool {
    // SAFETY: acts as the client on this thread until `RevertToSelf`.
    if unsafe { ImpersonateNamedPipeClient(pipe) }.is_err() {
        return false;
    }
    let mut token = HANDLE::default();
    // SAFETY: opened as the service itself; closed below.
    let opened = unsafe { OpenThreadToken(GetCurrentThread(), TOKEN_QUERY, true, &mut token) };
    let sid = opened.ok().and_then(|()| token_user::sid_of(token));
    // SAFETY: back to the service's own identity before anything else.
    // A failure here would leave the thread as the client: the service
    // stops rather than go on so.
    if unsafe { RevertToSelf() }.is_err() {
        std::process::abort();
    }
    if !token.is_invalid() {
        // SAFETY: opened above.
        let _ = unsafe { CloseHandle(token) };
    }
    sid.as_deref() == Some(user)
}
