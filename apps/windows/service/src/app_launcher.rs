//! Starts the app in the console session when the user who installed the
//! service is signed in there and the app is not running: as that user,
//! on their desktop, with their environment (never as SYSTEM).

use std::os::windows::ffi::OsStrExt;
use std::path::Path;

use windows::Win32::Foundation::{CloseHandle, HANDLE};
use windows::Win32::System::Environment::{CreateEnvironmentBlock, DestroyEnvironmentBlock};
use windows::Win32::System::RemoteDesktop::{WTSGetActiveConsoleSessionId, WTSQueryUserToken};
use windows::Win32::System::Threading::{
    CREATE_UNICODE_ENVIRONMENT, CreateProcessAsUserW, PROCESS_INFORMATION, STARTUPINFOW,
};
use windows::core::{PCWSTR, PWSTR};

use home_night::token_user;

use crate::session_processes;

/// No session is attached to the console.
const NO_SESSION: u32 = 0xFFFF_FFFF;

/// What a check found.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AppCheck {
    /// The user is not at the console.
    Away,
    /// The app runs.
    Running,
    /// The app did not run, and was started (or tried).
    Started,
}

/// Starts `app` for `user` if it should run and does not.
pub fn ensure(user: &str, app: &Path) -> AppCheck {
    // SAFETY: no arguments.
    let session = unsafe { WTSGetActiveConsoleSessionId() };
    if session == NO_SESSION {
        return AppCheck::Away;
    }
    let mut token = HANDLE::default();
    // SAFETY: `token` is closed below. Fails when no one is signed in.
    if unsafe { WTSQueryUserToken(session, &mut token) }.is_err() {
        return AppCheck::Away;
    }
    let file_name = app.file_name().and_then(|name| name.to_str());
    let check = if token_user::sid_of(token).as_deref() != Some(user) {
        AppCheck::Away
    } else if file_name.is_none_or(|name| session_processes::runs(session, name)) {
        AppCheck::Running
    } else {
        if let Err(error) = launch(token, app) {
            eprintln!("the app could not be started: {error}");
        }
        AppCheck::Started
    };
    // SAFETY: opened above.
    let _ = unsafe { CloseHandle(token) };
    check
}

fn launch(token: HANDLE, app: &Path) -> windows::core::Result<()> {
    let wide = |text: &std::ffi::OsStr| text.encode_wide().chain([0]).collect::<Vec<u16>>();
    let application = wide(app.as_os_str());
    // The command line is changed by the call, so it is its own buffer.
    let mut command_line = wide(format!("\"{}\"", app.display()).as_ref());
    let folder = app.parent().map(|folder| wide(folder.as_os_str()));
    let mut desktop = wide("winsta0\\default".as_ref());
    let startup = STARTUPINFOW {
        cb: size_of::<STARTUPINFOW>() as u32,
        lpDesktop: PWSTR(desktop.as_mut_ptr()),
        ..Default::default()
    };
    let mut environment = std::ptr::null_mut();
    // SAFETY: freed below.
    unsafe { CreateEnvironmentBlock(&mut environment, Some(token), false) }?;
    let mut process = PROCESS_INFORMATION::default();
    // SAFETY: every buffer lives across the call.
    let started = unsafe {
        CreateProcessAsUserW(
            Some(token),
            PCWSTR(application.as_ptr()),
            Some(PWSTR(command_line.as_mut_ptr())),
            None,
            None,
            false,
            CREATE_UNICODE_ENVIRONMENT,
            Some(environment),
            folder
                .as_ref()
                .map_or(PCWSTR::null(), |folder| PCWSTR(folder.as_ptr())),
            &startup,
            &mut process,
        )
    };
    // SAFETY: made above.
    let _ = unsafe { DestroyEnvironmentBlock(environment) };
    started?;
    // SAFETY: the handles the call gave.
    unsafe {
        let _ = CloseHandle(process.hThread);
        let _ = CloseHandle(process.hProcess);
    }
    Ok(())
}
