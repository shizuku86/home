use crate::SettingsError;

/// Why a saved `NightState` cannot be used.
#[derive(Debug, PartialEq, Eq)]
pub enum LoadError {
    /// Not the JSON `NightState::to_json` writes.
    Json(String),
    /// Settings in it that cannot be used.
    Settings(SettingsError),
}
