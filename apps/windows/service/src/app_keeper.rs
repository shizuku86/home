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

use home_night::event_log::{Happening, Watched};
use home_night::local_time;
use home_night::night_file::NightFile;
use home_restriction::Phase;

use crate::app_launcher::{self, AppCheck};
use crate::clock_watch::ClockWatch;
use crate::service_names::NAME;
use crate::service_trail::ServiceTrail;
use crate::{data_folder, pipe_server};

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
    TimeChanged,
    /// Stopped (by an administrator): recorded.
    Stop,
    /// Windows is shutting down: a proper end, not recorded.
    Shutdown,
}

fn keep() -> windows_service::Result<()> {
    let Some((user, app)) = KEPT.get() else {
        return Ok(());
    };
    let (send, receive) = mpsc::channel();
    let status = service_control_handler::register(NAME, move |control| match control {
        ServiceControl::Stop => {
            let _ = send.send(Wake::Stop);
            ServiceControlHandlerResult::NoError
        }
        ServiceControl::Shutdown => {
            let _ = send.send(Wake::Shutdown);
            ServiceControlHandlerResult::NoError
        }
        ServiceControl::TimeChange => {
            let _ = send.send(Wake::TimeChanged);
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
            | ServiceControlAccept::SESSION_CHANGE
            | ServiceControlAccept::TIME_CHANGE,
    ))?;
    let stopped = |exit_code| {
        status.set_service_status(ServiceStatus {
            exit_code,
            ..state(ServiceState::Stopped, ServiceControlAccept::empty())
        })
    };
    // Without its state or its pipe the service is no use: it ends with an
    // error, and the service manager starts it again (failure actions).
    let folder = match data_folder::open() {
        Ok(folder) => folder,
        Err(error) => {
            eprintln!("{error}");
            return stopped(ServiceExitCode::ServiceSpecific(2));
        }
    };
    let night = Arc::new(NightFile::open(&folder));
    let (trail, gap) = ServiceTrail::open(&folder, local_time::now());
    record(&night, gap);
    let mut clock = ClockWatch::new();
    let mut app_was = AppCheck::Away;
    if let Err(error) = pipe_server::start(night.clone(), user.clone()) {
        eprintln!("{error}");
        return stopped(ServiceExitCode::ServiceSpecific(3));
    }
    // Asked to stop: a normal end. The channel lost: an error, so the
    // service manager starts it again.
    let exit_code = loop {
        let now = local_time::now();
        night.advance(now);
        trail.beat(now);
        let app_is = app_launcher::ensure(user, app);
        // Running at the last check, and not now: it was ended (the tray's
        // 終了 is off while the service runs).
        if app_was == AppCheck::Running && app_is == AppCheck::Started && is_night(&night, now) {
            record(&night, Some(Watched::AppEnded { at: now }));
        }
        app_was = app_is;
        match receive.recv_timeout(EVERY) {
            Ok(Wake::Check) => {}
            // Compared every time, also when Windows did not say: a change
            // just before this would otherwise be taken as the base.
            Err(RecvTimeoutError::Timeout) | Ok(Wake::TimeChanged) => {
                record(&night, clock.changed());
            }
            Ok(Wake::Stop) => {
                let now = local_time::now();
                // A proper end only once the stop is kept: otherwise the
                // next start finds a gap, and the stop leaves a trace still.
                if record(&night, Some(Watched::ServiceStopped { at: now })) {
                    trail.end(now);
                }
                break ServiceExitCode::Win32(0);
            }
            Ok(Wake::Shutdown) => {
                trail.end(local_time::now());
                break ServiceExitCode::Win32(0);
            }
            Err(RecvTimeoutError::Disconnected) => break ServiceExitCode::ServiceSpecific(1),
        }
    };
    stopped(exit_code)
}

/// Records what was found, if anything; whether it was kept.
fn record(night: &NightFile, found: Option<Watched>) -> bool {
    night
        .events()
        .add(found.map(Happening::Watched))
        .inspect_err(|error| eprintln!("the event could not be recorded: {error}"))
        .is_ok()
}

/// Whether the night restriction is on, or lifted for an emergency unlock.
fn is_night(night: &NightFile, now: chrono::NaiveDateTime) -> bool {
    matches!(
        night.phase(now).0,
        Phase::Restricted { .. } | Phase::Unlocked { .. }
    )
}
