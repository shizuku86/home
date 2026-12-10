use chrono::NaiveDateTime;

/// One night on the calendar.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Night {
    /// The warning shows from here.
    pub warns_at: NaiveDateTime,
    /// The restriction starts here (bedtime and grace).
    pub starts_at: NaiveDateTime,
    /// おはよう can be pressed from here.
    pub wake_at: NaiveDateTime,
}
