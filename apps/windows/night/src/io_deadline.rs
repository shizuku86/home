//! A time limit on the reads and writes of a pipe: when it passes, the
//! I/O still waiting on the handle is cancelled and fails, so a far end
//! that connects and then says nothing holds nothing up. Dropping the
//! deadline ends the watch, and waits for it, before the handle may close.

use std::fs::File;
use std::os::windows::io::AsRawHandle;
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use windows::Win32::Foundation::HANDLE;
use windows::Win32::System::IO::CancelIoEx;

pub struct IoDeadline {
    stop: Option<Sender<()>>,
    watch: Option<JoinHandle<()>>,
}

impl IoDeadline {
    /// Cancels the I/O on `file` after `after`, unless dropped first.
    /// `file` must outlive the deadline.
    pub fn start(file: &File, after: Duration) -> Self {
        // As a number, to cross to the watching thread.
        let handle = file.as_raw_handle() as usize;
        let (stop, stopped) = mpsc::channel::<()>();
        let watch = thread::spawn(move || {
            if stopped.recv_timeout(after) == Err(RecvTimeoutError::Timeout) {
                // SAFETY: the file is open until the deadline is dropped,
                // which waits for this thread.
                let _ = unsafe { CancelIoEx(HANDLE(handle as *mut _), None) };
            }
        });
        Self {
            stop: Some(stop),
            watch: Some(watch),
        }
    }
}

impl Drop for IoDeadline {
    fn drop(&mut self) {
        drop(self.stop.take());
        if let Some(watch) = self.watch.take() {
            let _ = watch.join();
        }
    }
}

#[cfg(test)]
mod tests {
    use std::io::Read;
    use std::os::windows::io::FromRawHandle;
    use std::time::Instant;

    use windows::Win32::Storage::FileSystem::PIPE_ACCESS_DUPLEX;
    use windows::Win32::System::Pipes::{CreateNamedPipeW, PIPE_TYPE_BYTE, PIPE_WAIT};
    use windows::core::HSTRING;

    use super::*;

    #[test]
    fn cancels_a_read_that_waits_too_long() {
        let name = format!(r"\\.\pipe\home-deadline-test-{}", std::process::id());
        // SAFETY: the handle is owned by the File made below.
        let server = unsafe {
            CreateNamedPipeW(
                &HSTRING::from(name.as_str()),
                PIPE_ACCESS_DUPLEX,
                PIPE_TYPE_BYTE | PIPE_WAIT,
                1,
                512,
                512,
                0,
                None,
            )
        };
        assert!(!server.is_invalid());
        // SAFETY: made above, closed with the File.
        let _server = unsafe { File::from_raw_handle(server.0) };
        let mut client = std::fs::OpenOptions::new()
            .read(true)
            .write(true)
            .open(&name)
            .unwrap();
        let started = Instant::now();
        let deadline = IoDeadline::start(&client, Duration::from_millis(200));
        // The server says nothing: the read waits until it is cancelled.
        assert!(client.read(&mut [0u8; 8]).is_err());
        drop(deadline);
        assert!(started.elapsed() < Duration::from_secs(5));
    }
}
