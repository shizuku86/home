use crate::time;

/// What the restriction is at a moment (`home_restriction::Phase`), with the
/// times as text.
#[derive(Debug, PartialEq, Eq, uniffi::Enum)]
pub enum Phase {
    Free,
    Warning {
        starts_at: String,
    },
    Restricted {
        wake_at: String,
        unlock_at: Option<String>,
    },
    Unlocked {
        until: String,
        wake_at: String,
    },
}

impl From<home_restriction::Phase> for Phase {
    fn from(phase: home_restriction::Phase) -> Self {
        use home_restriction::Phase as Rules;
        match phase {
            Rules::Free => Self::Free,
            Rules::Warning { starts_at } => Self::Warning {
                starts_at: time::format(starts_at),
            },
            Rules::Restricted { wake_at, unlock_at } => Self::Restricted {
                wake_at: time::format(wake_at),
                unlock_at: unlock_at.map(time::format),
            },
            Rules::Unlocked { until, wake_at } => Self::Unlocked {
                until: time::format(until),
                wake_at: time::format(wake_at),
            },
        }
    }
}
