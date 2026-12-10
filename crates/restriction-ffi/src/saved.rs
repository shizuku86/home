use home_restriction::{Restriction, Settings, SettingsBook};
use serde::{Deserialize, Serialize};

/// Everything `Night` keeps across launches.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Saved {
    pub restriction: Restriction,
    pub settings: SettingsBook,
}

impl Default for Saved {
    fn default() -> Self {
        Self {
            restriction: Restriction::default(),
            settings: SettingsBook::new(Settings::default()),
        }
    }
}
