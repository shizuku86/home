//! What is sounding, or waits to: an alarm, a snoozed alarm, a timer, or
//! the wake alarm.

use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum RingKind {
    Alarm,
    Timer,
    Wake,
}

impl RingKind {
    /// What it is called: the ringing window's title and the notice's.
    pub fn name(self) -> &'static str {
        match self {
            Self::Alarm => home_text::clock::alarm(),
            Self::Timer => home_text::clock::timer(),
            Self::Wake => home_text::clock::wake(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Ring {
    /// What it is and when, so the same is never queued twice.
    pub key: String,
    pub kind: RingKind,
    /// The alarm's or the timer's id; the wake alarm has none.
    pub id: String,
    pub name: String,
    pub sound: String,
    pub snooze_minutes: u32,
    /// A one-time alarm: turned off once it has rung.
    pub once: bool,
    /// When it was to ring (ms).
    pub due: i64,
    /// The wake alarm's: when おはよう works (ms).
    pub wake_at: Option<i64>,
    /// When it began to sound, first in line (ms): it stops by itself ten
    /// minutes on.
    pub started_at: Option<i64>,
}
