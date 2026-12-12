//! The service's side of the pipe (`home_night::names::PIPE`): only SYSTEM
//! and the user who installed the service may open it, never from another
//! computer, and each connection is checked again by who is on the other
//! end. Each connection gets one request, answered by the service's rules,
//! on its own thread, so a connection that sends nothing holds up no other.

use std::fs::File;
use std::io::BufReader;
use std::os::windows::io::{AsRawHandle, FromRawHandle};
use std::sync::Arc;
use std::thread;

use home_night::names::PIPE;
use home_night::night_file::NightFile;
use home_night::night_request::NightRequest;
use home_night::{line_io, local_time};
use windows::Win32::Foundation::{ERROR_PIPE_CONNECTED, HANDLE};
use windows::Win32::Storage::FileSystem::PIPE_ACCESS_DUPLEX;
use windows::Win32::System::Pipes::{
    ConnectNamedPipe, CreateNamedPipeW, PIPE_READMODE_BYTE, PIPE_REJECT_REMOTE_CLIENTS,
    PIPE_TYPE_BYTE, PIPE_UNLIMITED_INSTANCES, PIPE_WAIT,
};
use windows::core::HSTRING;

use crate::pipe_client_check;
use crate::security_descriptor::SecurityDescriptor;

/// Answers on the pipe until the service ends.
pub fn start(night: Arc<NightFile>, user: String) -> Result<(), String> {
    // SYSTEM: anything. The user: read, and write data (0x12008b is
    // FILE_GENERIC_READ | FILE_WRITE_DATA), but not make instances of the
    // pipe, which FILE_GENERIC_WRITE would allow. No one else.
    let descriptor =
        SecurityDescriptor::from_sddl(&format!("D:P(A;;GA;;;SY)(A;;0x12008b;;;{user})"))
            .map_err(|error| format!("the pipe's access could not be made: {error}"))?;
    thread::spawn(move || {
        loop {
            let attributes = descriptor.attributes();
            // SAFETY: `attributes` points at `descriptor`, alive across the
            // call; the handle is owned by the File made below.
            let pipe = unsafe {
                CreateNamedPipeW(
                    &HSTRING::from(PIPE),
                    PIPE_ACCESS_DUPLEX,
                    PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT | PIPE_REJECT_REMOTE_CLIENTS,
                    PIPE_UNLIMITED_INSTANCES,
                    4096,
                    4096,
                    0,
                    Some(&attributes),
                )
            };
            if pipe.is_invalid() {
                eprintln!("the pipe could not be made");
                thread::sleep(std::time::Duration::from_secs(1));
                continue;
            }
            // SAFETY: waits for a client on the pipe made above. A client
            // that came between the two calls is connected too.
            let connected = match unsafe { ConnectNamedPipe(pipe, None) } {
                Ok(()) => true,
                Err(error) => error.code() == ERROR_PIPE_CONNECTED.to_hresult(),
            };
            // SAFETY: the handle is ours, closed with the File.
            let file = unsafe { File::from_raw_handle(pipe.0) };
            if !connected {
                continue;
            }
            let night = night.clone();
            let user = user.clone();
            thread::spawn(move || serve(&file, &night, &user));
        }
    });
    Ok(())
}

fn serve(file: &File, night: &NightFile, user: &str) {
    if !pipe_client_check::is_user(HANDLE(file.as_raw_handle()), user) {
        return;
    }
    let Ok(request) = line_io::read::<NightRequest>(&mut BufReader::new(file)) else {
        return;
    };
    let answer = request.answer(night, local_time::now());
    let mut writer = file;
    let _ = line_io::write(&mut writer, &answer);
}
