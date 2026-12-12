//! Whether the service (`apps/windows/service`) runs: it starts the app
//! again when it ends, so 終了 would only close it for a few seconds.
//! Anyone may ask the service manager this.

use windows::Win32::System::Services::{
    CloseServiceHandle, OpenSCManagerW, OpenServiceW, QueryServiceStatus, SC_MANAGER_CONNECT,
    SERVICE_QUERY_STATUS, SERVICE_RUNNING, SERVICE_STATUS,
};
use windows::core::{PCWSTR, w};

/// The service's name (`service_names::NAME` in the service).
const NAME: PCWSTR = w!("home-service");

pub fn is_running() -> bool {
    // SAFETY: each handle opened here is closed here.
    unsafe {
        let Ok(manager) = OpenSCManagerW(PCWSTR::null(), PCWSTR::null(), SC_MANAGER_CONNECT) else {
            return false;
        };
        let running = match OpenServiceW(manager, NAME, SERVICE_QUERY_STATUS) {
            Ok(service) => {
                let mut status = SERVICE_STATUS::default();
                let running = QueryServiceStatus(service, &mut status).is_ok()
                    && status.dwCurrentState == SERVICE_RUNNING;
                let _ = CloseServiceHandle(service);
                running
            }
            Err(_) => false,
        };
        let _ = CloseServiceHandle(manager);
        running
    }
}
