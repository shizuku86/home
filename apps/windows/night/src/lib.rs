//! What the Windows app and its service share (docs/windows-app-design.md
//! 3 and 5): the night restriction kept in a file, the requests between
//! them over a named pipe, and who a token belongs to. The service owns
//! the restriction once installed; without it, the app keeps it itself
//! with the same `NightFile`.

pub mod event_log;
pub mod io_deadline;
pub mod line_io;
pub mod local_time;
pub mod names;
pub mod night_file;
pub mod night_request;
pub mod pipe_client;
pub mod token_user;
