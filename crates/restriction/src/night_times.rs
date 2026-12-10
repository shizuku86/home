use chrono::{NaiveTime, Timelike};
use serde::{Deserialize, Serialize};

const DAY: i64 = 24 * 60;

/// Bedtime and wake time of one night, as set for a day of the week.
///
/// A night belongs to the evening it starts on. A bedtime before noon is
/// after midnight (01:00 is late that night, not the morning before), and
/// the wake time is the first one after the bedtime.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct NightTimes {
    pub bed: NaiveTime,
    pub wake: NaiveTime,
}

impl NightTimes {
    pub fn new(bed: NaiveTime, wake: NaiveTime) -> Self {
        Self { bed, wake }
    }

    /// Minutes from noon of the evening to the bedtime.
    pub fn bed_offset(&self) -> i64 {
        from_noon(self.bed)
    }

    /// Minutes from noon of the evening to the wake time.
    pub fn wake_offset(&self) -> i64 {
        let wake = from_noon(self.wake);
        if wake > self.bed_offset() {
            wake
        } else {
            wake + DAY
        }
    }
}

/// Minutes after noon, 0 to a day; seconds are dropped.
fn from_noon(time: NaiveTime) -> i64 {
    let minutes = i64::from(time.num_seconds_from_midnight() / 60);
    (minutes - 12 * 60).rem_euclid(DAY)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn times(bed: &str, wake: &str) -> NightTimes {
        let at = |t: &str| NaiveTime::parse_from_str(t, "%H:%M").unwrap();
        NightTimes::new(at(bed), at(wake))
    }

    #[test]
    fn counts_from_noon_of_the_evening() {
        let night = times("23:00", "07:00");
        assert_eq!(night.bed_offset(), 11 * 60);
        assert_eq!(night.wake_offset(), 19 * 60);
    }

    #[test]
    fn takes_a_morning_bedtime_as_after_midnight() {
        let night = times("01:30", "09:00");
        assert_eq!(night.bed_offset(), 13 * 60 + 30);
        assert_eq!(night.wake_offset(), 21 * 60);
    }

    #[test]
    fn wakes_on_the_next_noon_cycle_when_needed() {
        // Bed at 11:00 is the next day's 11:00; waking at 11:30 comes after.
        let night = times("11:00", "11:30");
        assert_eq!(night.bed_offset(), 23 * 60);
        assert_eq!(night.wake_offset(), 23 * 60 + 30);
        // Bed at 13:00, wake at 12:30: the wake is a whole cycle later.
        let night = times("13:00", "12:30");
        assert_eq!(night.wake_offset(), DAY + 30);
    }
}
