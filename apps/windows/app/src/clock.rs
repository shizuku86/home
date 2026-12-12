//! The PC's local time, the time the rules use, and the moments (ms since
//! 1970, UTC) the clock data holds.

use chrono::{DateTime, Duration, Local, NaiveDateTime, TimeZone, Timelike, Utc};

/// Now, to the second.
pub fn now() -> NaiveDateTime {
    let now = Local::now().naive_local();
    now.with_nanosecond(0).unwrap_or(now)
}

/// Now, in ms.
pub fn now_millis() -> i64 {
    Utc::now().timestamp_millis()
}

/// The wall-clock time here of a moment.
pub fn wall(millis: i64) -> NaiveDateTime {
    DateTime::from_timestamp_millis(millis)
        .unwrap_or_default()
        .with_timezone(&Local)
        .naive_local()
}

/// The moment of a wall-clock time here: the first of a time summer time
/// repeats, and for one it skips, the moment after the skip.
pub fn moment(wall: NaiveDateTime) -> i64 {
    (0..=3)
        .find_map(|hours| {
            Local
                .from_local_datetime(&(wall + Duration::hours(hours)))
                .earliest()
        })
        .map_or(0, |at| at.timestamp_millis())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn turns_moments_into_wall_times_and_back() {
        let at = now_millis() / 60_000 * 60_000;
        assert_eq!(moment(wall(at)), at);
    }
}
