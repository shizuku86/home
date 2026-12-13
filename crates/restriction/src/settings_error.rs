use chrono::Weekday;

/// Why settings cannot be used.
#[derive(Debug, PartialEq, Eq)]
pub enum SettingsError {
    /// The night of this day starts (bedtime and grace) at or after its
    /// wake time.
    NoNight(Weekday),
    /// The grace is longer than the longest allowed.
    Grace,
    /// The wait before an emergency unlock is out of range.
    Wait,
    /// The minutes of an emergency unlock are out of range.
    Unlock,
    /// The phrase of the emergency unlock is too short or too long.
    Phrase,
}
