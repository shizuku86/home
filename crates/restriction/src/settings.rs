use chrono::NaiveTime;
use serde::{Deserialize, Serialize};

use crate::{NightTimes, Schedule, SettingsError};

/// How long before the restriction its warning shows.
pub const WARNING_MINUTES: i64 = 30;

const MAX_GRACE: u32 = 120;
const WAIT: std::ops::RangeInclusive<u32> = 1..=60;
const UNLOCK: std::ops::RangeInclusive<u32> = 1..=120;
const PHRASE: std::ops::RangeInclusive<usize> = 10..=200;

/// The night restriction's settings (the sleep settings, shared by every
/// device).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Settings {
    pub schedule: Schedule,
    /// Minutes after the bedtime before the restriction starts.
    pub grace_minutes: u32,
    /// Minutes to wait after asking for an emergency unlock.
    pub wait_minutes: u32,
    /// Minutes an emergency unlock lasts.
    pub unlock_minutes: u32,
    /// What to type to ask for an emergency unlock.
    pub phrase: String,
}

impl Default for Settings {
    fn default() -> Self {
        let at = |hour| NaiveTime::from_hms_opt(hour, 0, 0).expect("a valid hour");
        Self {
            schedule: Schedule::every_day(NightTimes::new(at(23), at(7))),
            grace_minutes: 15,
            wait_minutes: 5,
            unlock_minutes: 15,
            phrase: "私は眠る時間を削って、いまこのコンピュータを使います".into(),
        }
    }
}

impl Settings {
    /// The default values, with no night on any day: the restriction does
    /// nothing until times are set.
    pub fn without_nights() -> Self {
        Self {
            schedule: Schedule::no_nights(),
            ..Self::default()
        }
    }

    /// Minutes from noon of the evening to the start of the restriction on a
    /// night with `times`.
    pub fn start_offset(&self, times: &NightTimes) -> i64 {
        times.bed_offset() + i64::from(self.grace_minutes)
    }

    /// Whether these settings can be used.
    pub fn check(&self) -> Result<(), SettingsError> {
        if self.grace_minutes > MAX_GRACE {
            return Err(SettingsError::Grace);
        }
        if !WAIT.contains(&self.wait_minutes) {
            return Err(SettingsError::Wait);
        }
        if !UNLOCK.contains(&self.unlock_minutes) {
            return Err(SettingsError::Unlock);
        }
        if !PHRASE.contains(&self.phrase.trim().chars().count()) {
            return Err(SettingsError::Phrase);
        }
        for (day, times) in self.schedule.days() {
            if let Some(times) = times
                && self.start_offset(&times) >= times.wake_offset()
            {
                return Err(SettingsError::NoNight(day));
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Weekday;

    #[test]
    fn starts_with_usable_defaults() {
        let settings = Settings::default();
        assert_eq!(settings.check(), Ok(()));
        assert_eq!(
            (
                settings.grace_minutes,
                settings.wait_minutes,
                settings.unlock_minutes
            ),
            (15, 5, 15)
        );
    }

    #[test]
    fn refuses_values_out_of_range() {
        let with = |change: fn(&mut Settings)| {
            let mut settings = Settings::default();
            change(&mut settings);
            settings.check()
        };
        assert_eq!(with(|s| s.grace_minutes = 121), Err(SettingsError::Grace));
        assert_eq!(with(|s| s.wait_minutes = 0), Err(SettingsError::Wait));
        assert_eq!(with(|s| s.unlock_minutes = 121), Err(SettingsError::Unlock));
        assert_eq!(
            with(|s| s.phrase = "  短い  ".into()),
            Err(SettingsError::Phrase)
        );
        assert_eq!(
            with(|s| s.phrase = "長".repeat(201)),
            Err(SettingsError::Phrase)
        );
        assert_eq!(with(|s| s.phrase = "長".repeat(200)), Ok(()));
    }

    #[test]
    fn refuses_a_night_that_ends_before_it_starts() {
        let at = |h, m| NaiveTime::from_hms_opt(h, m, 0).unwrap();
        let mut settings = Settings::default();
        // Bed at 06:50 and the grace of 15 minutes pass the wake at 07:00.
        settings.schedule = settings
            .schedule
            .with_day(Weekday::Wed, Some(NightTimes::new(at(6, 50), at(7, 0))));
        assert_eq!(settings.check(), Err(SettingsError::NoNight(Weekday::Wed)));
    }
}
