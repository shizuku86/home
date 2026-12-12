use chrono::NaiveDateTime;
use serde::{Deserialize, Serialize};

/// What the restriction is at a moment, for the screen.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Phase {
    /// No restriction.
    Free,
    /// The restriction starts at `starts_at`.
    Warning { starts_at: NaiveDateTime },
    /// Restricted. おはよう works from `wake_at`; an asked unlock opens at
    /// `unlock_at`.
    Restricted {
        wake_at: NaiveDateTime,
        unlock_at: Option<NaiveDateTime>,
    },
    /// Unlocked until `until`, then restricted again.
    Unlocked {
        until: NaiveDateTime,
        wake_at: NaiveDateTime,
    },
}
