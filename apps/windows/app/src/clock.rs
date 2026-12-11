//! The PC's local time, the time the rules use.

use chrono::{Local, NaiveDateTime, Timelike};

/// Now, to the second.
pub fn now() -> NaiveDateTime {
    let now = Local::now().naive_local();
    now.with_nanosecond(0).unwrap_or(now)
}
