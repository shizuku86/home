use chrono::NaiveDateTime;
use serde::{Deserialize, Serialize};

/// Why the restriction did not do what was asked.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Refusal {
    /// There is no restriction to end.
    NotAsleep,
    /// おはよう works from `from`.
    TooEarly { from: NaiveDateTime },
    /// An unlock is already asked for or open.
    Unlocking,
    /// The phrase typed is not the one set.
    WrongPhrase,
}
