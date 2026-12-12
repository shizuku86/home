//! Whether the service (`apps/windows/service`) is installed and runs.
//! Installed, it owns the night restriction; running, it starts the app
//! again when it ends, so 終了 would only close it for a few seconds.
//! Anyone may ask the service manager this.

use home_night::names::SERVICE;
use windows::Win32::System::Services::{
    CloseServiceHandle, OpenSCManagerW, OpenServiceW, QueryServiceStatus, SC_MANAGER_CONNECT,
    SERVICE_QUERY_STATUS, SERVICE_RUNNING, SERVICE_STATUS,
};
use windows::core::{HSTRING, PCWSTR};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Presence {
    Missing,
    Stopped,
    Running,
}

pub fn now() -> Presence {
    // SAFETY: each handle opened here is closed here.
    unsafe {
        let Ok(manager) = OpenSCManagerW(PCWSTR::null(), PCWSTR::null(), SC_MANAGER_CONNECT) else {
            return Presence::Missing;
        };
        let presence = match OpenServiceW(manager, &HSTRING::from(SERVICE), SERVICE_QUERY_STATUS) {
            Ok(service) => {
                let mut status = SERVICE_STATUS::default();
                let running = QueryServiceStatus(service, &mut status).is_ok()
                    && status.dwCurrentState == SERVICE_RUNNING;
                let _ = CloseServiceHandle(service);
                if running {
                    Presence::Running
                } else {
                    Presence::Stopped
                }
            }
            Err(_) => Presence::Missing,
        };
        let _ = CloseServiceHandle(manager);
        presence
    }
}
