//! The service's side of the pipe (`home_night::names::PIPE`): only SYSTEM
//! and the user who installed the service may open it, never from another
//! computer, and each connection is checked again by who is on the other
//! end. Each connection gets one request, answered by the service's rules,
//! on its own thread, within 2 seconds; at most 8 at a time, so
//! connections that send nothing hold up nothing for long.

use std::fs::File;
use std::io::BufReader;
use std::os::windows::io::{AsRawHandle, FromRawHandle};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;
use std::time::Duration;

use home_night::io_deadline::IoDeadline;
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
            let Some(slot) = Slot::take() else {
                // Too many at once: this one is closed unanswered.
                continue;
            };
            let night = night.clone();
            let user = user.clone();
            thread::spawn(move || {
                serve(&file, &night, &user);
                drop(slot);
            });
        }
    });
    Ok(())
}

/// The longest a connection is served.
const WAIT: Duration = Duration::from_secs(2);
/// The most connections served at once.
const MOST: usize = 8;

static SERVED: AtomicUsize = AtomicUsize::new(0);

/// One of the `MOST` places, given back when dropped.
struct Slot;

impl Slot {
    fn take() -> Option<Self> {
        SERVED
            .fetch_update(Ordering::AcqRel, Ordering::Acquire, |served| {
                (served < MOST).then_some(served + 1)
            })
            .ok()
            .map(|_| Self)
    }
}

impl Drop for Slot {
    fn drop(&mut self) {
        SERVED.fetch_sub(1, Ordering::AcqRel);
    }
}

fn serve(file: &File, night: &NightFile, user: &str) {
    let deadline = IoDeadline::start(file, WAIT);
    // The client can be told apart only once something was read from it.
    let request = line_io::read::<NightRequest>(&mut BufReader::new(file));
    let Ok(request) = request else {
        return;
    };
    if !pipe_client_check::is_user(HANDLE(file.as_raw_handle()), user) {
        return;
    }
    let answer = request.answer(night, local_time::now());
    let mut writer = file;
    let _ = line_io::write(&mut writer, &answer);
    drop(deadline);
}
