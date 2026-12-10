use chrono::NaiveDateTime;
use serde::{Deserialize, Serialize};

/// What the restriction did, to be recorded (docs/windows-app-design.md, 7).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Event {
    /// The restriction started.
    Slept { at: NaiveDateTime, by: Trigger },
    /// おはよう ended it.
    Woke { at: NaiveDateTime },
    /// The emergency unlock was asked for; it opens at `ready_at` and
    /// lasts until `until`, with the settings at the time asked.
    UnlockAsked {
        at: NaiveDateTime,
        ready_at: NaiveDateTime,
        until: NaiveDateTime,
        reason: Option<String>,
    },
    /// The asked unlock was called off before it opened.
    UnlockCancelled { at: NaiveDateTime },
    /// The emergency unlock opened.
    Unlocked {
        at: NaiveDateTime,
        until: NaiveDateTime,
    },
    /// The restriction came back after an unlock.
    Relocked { at: NaiveDateTime },
}

/// What started the restriction.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Trigger {
    /// おやすみ.
    Button,
    /// The bedtime and grace passed.
    Schedule,
}
