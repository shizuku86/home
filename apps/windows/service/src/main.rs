//! The service of the Windows app (docs/windows-app-design.md 3): runs as
//! SYSTEM, which only an administrator can stop, and keeps the app running
//! in the session of the user who installed it: started at sign-in, and
//! started again when it ends. It owns the night restriction too, and
//! answers the app over a named pipe (W3b).
//!
//! `home-service install [--app <path>]` and `home-service uninstall` are
//! run as an administrator; `run` is how the service manager starts it.

mod app_keeper;
mod app_launcher;
mod clock_watch;
mod data_folder;
mod folder_trust;
mod installer;
mod known_folders;
mod pipe_client_check;
mod pipe_server;
mod security_descriptor;
mod service_args;
mod service_names;
mod service_stop;
mod service_trail;
mod session_processes;

use std::process::ExitCode;

use service_args::Command;

fn main() -> ExitCode {
    let command = match service_args::parse(std::env::args_os().skip(1)) {
        Ok(command) => command,
        Err(usage) => {
            eprintln!("{usage}");
            return ExitCode::FAILURE;
        }
    };
    let done = match command {
        Command::Install { app } => installer::install(app),
        Command::Uninstall => installer::uninstall(),
        Command::Run { user, app } => app_keeper::run(user, app),
    };
    match done {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}
