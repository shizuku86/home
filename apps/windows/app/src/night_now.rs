//! The night restriction at one moment, read once: the ticker derives the
//! cover, 終了 and the wake alarm all from the same reading.

use chrono::NaiveDateTime;
use home_restriction::{Phase, Settings, WakeTime};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NightNow {
    pub phase: Phase,
    /// The settings in force.
    pub settings: Settings,
    pub now: NaiveDateTime,
    /// The wake time of the sleep on (none: awake, or a nap).
    pub wake: Option<WakeTime>,
}

impl NightNow {
    /// Whether the restriction is on, or only lifted for an emergency
    /// unlock: the app may not quit then.
    pub fn is_asleep(&self) -> bool {
        matches!(
            self.phase,
            Phase::Restricted { .. } | Phase::Unlocked { .. }
        )
    }
}
