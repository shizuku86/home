//! The service itself: tells the service manager it runs, owns the night
//! restriction (answering the app on the pipe, and bringing it to the time
//! every 10 seconds), and checks the app every 10 seconds and at once when
//! a session changes (sign-in, unlock, a user switched to), until stopped.

use std::ffi::OsString;
use std::path::PathBuf;
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::{Arc, OnceLock};
use std::time::Duration;

use windows_service::service::{
    ServiceControl, ServiceControlAccept, ServiceExitCode, ServiceState, ServiceStatus, ServiceType,
};
use windows_service::service_control_handler::{self, ServiceControlHandlerResult};
use windows_service::{define_windows_service, service_dispatcher};

use home_night::local_time;
use home_night::night_file::NightFile;

use crate::service_names::NAME;
use crate::{app_launcher, data_folder, pipe_server};

/// How often the app is checked between session changes.
const EVERY: Duration = Duration::from_secs(10);

/// Who and what to keep running, from the command line.
static KEPT: OnceLock<(String, PathBuf)> = OnceLock::new();

define_windows_service!(ffi_service_main, service_main);

/// Hands this thread to the service manager until the service stops.
pub fn run(user: String, app: PathBuf) -> Result<(), String> {
    let _ = KEPT.set((user, app));
    service_dispatcher::start(NAME, ffi_service_main)
        .map_err(|error| format!("サービスとして起動できませんでした（{error}）。"))
}

fn service_main(_arguments: Vec<OsString>) {
    if let Err(error) = keep() {
        eprintln!("the service stopped: {error}");
    }
}

enum Wake {
    Check,
    Stop,
}

fn keep() -> windows_service::Result<()> {
    let Some((user, app)) = KEPT.get() else {
        return Ok(());
    };
    let (send, receive) = mpsc::channel();
    let status = service_control_handler::register(NAME, move |control| match control {
        ServiceControl::Stop | ServiceControl::Shutdown => {
            let _ = send.send(Wake::Stop);
            ServiceControlHandlerResult::NoError
        }
        ServiceControl::SessionChange(_) => {
            let _ = send.send(Wake::Check);
            ServiceControlHandlerResult::NoError
        }
        ServiceControl::Interrogate => ServiceControlHandlerResult::NoError,
        _ => ServiceControlHandlerResult::NotImplemented,
    })?;
    let state = |current_state, controls_accepted| ServiceStatus {
        service_type: ServiceType::OWN_PROCESS,
        current_state,
        controls_accepted,
        exit_code: ServiceExitCode::Win32(0),
        checkpoint: 0,
        wait_hint: Duration::default(),
        process_id: None,
    };
    status.set_service_status(state(
        ServiceState::Running,
        ServiceControlAccept::STOP
            | ServiceControlAccept::SHUTDOWN
            | ServiceControlAccept::SESSION_CHANGE,
    ))?;
    let stopped = |exit_code| {
        status.set_service_status(ServiceStatus {
            exit_code,
            ..state(ServiceState::Stopped, ServiceControlAccept::empty())
        })
    };
    // Without its state or its pipe the service is no use: it ends with an
    // error, and the service manager starts it again (failure actions).
    let night = match data_folder::open() {
        Ok(folder) => Arc::new(NightFile::open(&folder)),
        Err(error) => {
            eprintln!("{error}");
            return stopped(ServiceExitCode::ServiceSpecific(2));
        }
    };
    if let Err(error) = pipe_server::start(night.clone(), user.clone()) {
        eprintln!("{error}");
        return stopped(ServiceExitCode::ServiceSpecific(3));
    }
    // Asked to stop: a normal end. The channel lost: an error, so the
    // service manager starts it again.
    let exit_code = loop {
        night.advance(local_time::now());
        app_launcher::ensure(user, app);
        match receive.recv_timeout(EVERY) {
            Ok(Wake::Check) | Err(RecvTimeoutError::Timeout) => {}
            Ok(Wake::Stop) => break ServiceExitCode::Win32(0),
            Err(RecvTimeoutError::Disconnected) => break ServiceExitCode::ServiceSpecific(1),
        }
    };
    stopped(exit_code)
}
