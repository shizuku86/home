use chrono::NaiveDateTime;
use serde::{Deserialize, Serialize};

/// The wake time of the sleep on now, for the wake alarm
/// (docs/clock-design.md 5): asleep since `asleep_since`, おはよう works
/// from `at`. A nap (no wake time within reach of おやすみ) has none.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WakeTime {
    pub asleep_since: NaiveDateTime,
    pub at: NaiveDateTime,
}
