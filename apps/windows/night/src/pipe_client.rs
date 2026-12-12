//! The app's side of the pipe: one request, one answer within 2 seconds,
//! then the pipe is closed. The answer is taken only from a server in session 0, where
//! only services run: a program of the user's own that made a pipe of the
//! same name first cannot answer in the service's place.

use std::fs::{File, OpenOptions};
use std::io::{self, BufReader};
use std::os::windows::fs::OpenOptionsExt;
use std::os::windows::io::AsRawHandle;
use std::thread;
use std::time::Duration;

use windows::Win32::Foundation::HANDLE;
use windows::Win32::System::Pipes::GetNamedPipeServerSessionId;

use crate::io_deadline::IoDeadline;
use crate::line_io;
use crate::names::PIPE;
use crate::night_request::{NightAnswer, NightRequest};

const GENERIC_READ: u32 = 0x8000_0000;
const FILE_WRITE_DATA: u32 = 0x0002;

/// The longest the app waits for an answer.
const WAIT: Duration = Duration::from_secs(2);

/// Every instance of the pipe is serving another request.
const ERROR_PIPE_BUSY: i32 = 231;

pub fn ask(request: &NightRequest) -> io::Result<NightAnswer> {
    let pipe = open()?;
    let mut server_session = 0;
    // SAFETY: the handle is the open pipe's.
    unsafe { GetNamedPipeServerSessionId(HANDLE(pipe.as_raw_handle()), &mut server_session) }
        .map_err(io::Error::other)?;
    if server_session != 0 {
        return Err(io::Error::new(
            io::ErrorKind::PermissionDenied,
            "the pipe is not the service's",
        ));
    }
    // A server that takes the request and never answers holds the app
    // up for this long at most.
    let deadline = IoDeadline::start(&pipe, WAIT);
    let mut writer = &pipe;
    let answer = line_io::write(&mut writer, request)
        .and_then(|()| line_io::read(&mut BufReader::new(&pipe)));
    drop(deadline);
    answer
}

fn open() -> io::Result<File> {
    let mut tries = 0;
    loop {
        // Read, and write data: the access the service grants the user.
        match OpenOptions::new()
            .access_mode(GENERIC_READ | FILE_WRITE_DATA)
            .open(PIPE)
        {
            Err(error) if error.raw_os_error() == Some(ERROR_PIPE_BUSY) && tries < 25 => {
                tries += 1;
                thread::sleep(Duration::from_millis(20));
            }
            opened => return opened,
        }
    }
}
