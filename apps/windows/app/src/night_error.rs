//! Why a request to the night restriction did not happen: the rules
//! refused it, the settings could not be used, or the service could not
//! be reached.

use home_restriction::Refusal;
use home_text::night as text;

#[derive(Debug, PartialEq, Eq)]
pub enum NightError {
    Refused(Refusal),
    /// Night settings that cannot be used.
    BadSettings,
    Unreachable,
}

impl From<NightError> for String {
    fn from(error: NightError) -> Self {
        error.text()
    }
}

impl NightError {
    /// What the restriction screen says.
    pub fn text(self) -> String {
        match self {
            Self::Refused(Refusal::NotAsleep) => text::not_asleep().into(),
            Self::Refused(Refusal::TooEarly { from }) => text::too_early(from.format("%H:%M")),
            Self::Refused(Refusal::Unlocking) => text::unlocking().into(),
            Self::Refused(Refusal::WrongPhrase) => text::wrong_phrase().into(),
            Self::BadSettings => text::bad_settings().into(),
            Self::Unreachable => text::unreachable().into(),
        }
    }
}
