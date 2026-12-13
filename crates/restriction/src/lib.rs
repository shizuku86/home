//! The rules of the night restriction (docs/windows-app-design.md, 5 and 9):
//! when it starts, when it may end, the emergency unlock and the delay on
//! settings that ease it. No Windows and no clock here: every function takes
//! the time, so the rules are tested at any hour.
//!
//! Times are the PC's local wall-clock time (`NaiveDateTime`).

mod easing;
mod event;
mod load_error;
mod night;
mod night_state;
mod night_times;
mod nights;
mod phase;
mod refusal;
mod restriction;
mod schedule;
mod settings;
mod settings_book;
mod settings_error;
mod wake_time;

pub use easing::eases;
pub use event::{Event, Trigger};
pub use load_error::LoadError;
pub use night::Night;
pub use night_state::NightState;
pub use night_times::NightTimes;
pub use nights::Nights;
pub use phase::Phase;
pub use refusal::Refusal;
pub use restriction::Restriction;
pub use schedule::Schedule;
pub use settings::Settings;
pub use settings_book::{Change, SettingsBook};
pub use settings_error::SettingsError;
pub use wake_time::WakeTime;
