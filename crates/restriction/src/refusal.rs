use chrono::NaiveDateTime;

/// Why the restriction did not do what was asked.
#[derive(Debug, PartialEq, Eq)]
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
