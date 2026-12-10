use home_restriction::Refusal;

use crate::time;

/// Why a call on `Night` did nothing.
#[derive(Debug, PartialEq, Eq, thiserror::Error, uniffi::Error)]
pub enum NightError {
    #[error("not a local time: {text}")]
    BadTime { text: String },
    #[error("the settings cannot be used: {reason}")]
    BadSettings { reason: String },
    #[error("the saved state cannot be read: {reason}")]
    BadSaved { reason: String },
    #[error("there is no restriction to end")]
    NotAsleep,
    #[error("おはよう works from {from}")]
    TooEarly { from: String },
    #[error("an unlock is already asked for or open")]
    Unlocking,
    #[error("the phrase is not the one set")]
    WrongPhrase,
}

impl From<Refusal> for NightError {
    fn from(refusal: Refusal) -> Self {
        match refusal {
            Refusal::NotAsleep => Self::NotAsleep,
            Refusal::TooEarly { from } => Self::TooEarly {
                from: time::format(from),
            },
            Refusal::Unlocking => Self::Unlocking,
            Refusal::WrongPhrase => Self::WrongPhrase,
        }
    }
}
