//! The PC's local time, to the second: the time the rules use, the same in
//! the app and the service.

use chrono::{Local, NaiveDateTime, Timelike};

pub fn now() -> NaiveDateTime {
    let now = Local::now().naive_local();
    now.with_nanosecond(0).unwrap_or(now)
}
