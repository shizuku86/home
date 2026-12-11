//! The rules of the night restriction (`home-restriction`) for Swift, through
//! UniFFI: the iOS app keeps one `Night` and passes local times as text
//! (`2026-12-10T23:15:00`). Settings and events cross as JSON, in the same
//! shape as the rules' own serde.

mod night;
mod night_error;
mod phase;
mod time;

pub use night::{Night, default_settings};
pub use night_error::NightError;
pub use phase::Phase;

uniffi::setup_scaffolding!();
