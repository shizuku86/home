//! The command of the site's window for the night settings
//! (capabilities/site.json, only from https://home.shizuku86.com): it hands
//! over the settings saved in the sleep records. The rules decide when they
//! take effect: a change that eases the restriction waits a day
//! (docs/windows-app-design.md 9), so this can make nothing easier at once.

use std::sync::Arc;

use chrono::{NaiveDateTime, NaiveTime, Weekday};
use home_restriction::{NightTimes, Schedule, Settings};
use serde::Deserialize;
use tauri::State;

use crate::night_error::NightError;
use crate::night_keeper::NightKeeper;

/// The settings as the site writes them: the times as `HH:MM`, Monday
/// first, a day without times having no night.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GivenSettings {
    days: [Option<GivenNight>; 7],
    grace_minutes: u32,
    wait_minutes: u32,
    unlock_minutes: u32,
    phrase: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct GivenNight {
    bed: String,
    wake: String,
}

impl GivenSettings {
    /// The rules' settings; none when a time is not `HH:MM`.
    fn settings(self) -> Option<Settings> {
        let mut schedule = Schedule::no_nights();
        let mut day = Weekday::Mon;
        for night in self.days {
            let times = match night {
                Some(night) => Some(NightTimes::new(time(&night.bed)?, time(&night.wake)?)),
                None => None,
            };
            schedule = schedule.with_day(day, times);
            day = day.succ();
        }
        Some(Settings {
            schedule,
            grace_minutes: self.grace_minutes,
            wait_minutes: self.wait_minutes,
            unlock_minutes: self.unlock_minutes,
            phrase: self.phrase,
        })
    }
}

fn time(text: &str) -> Option<NaiveTime> {
    (text.len() == 5)
        .then(|| NaiveTime::parse_from_str(text, "%H:%M").ok())
        .flatten()
}

/// Hands over the night settings; answers when they take effect (none:
/// now), or why they were not taken.
#[tauri::command]
pub fn night_settings_changed(
    keeper: State<'_, Arc<NightKeeper>>,
    settings: GivenSettings,
) -> Result<Option<NaiveDateTime>, String> {
    let settings = settings.settings().ok_or(NightError::BadSettings)?;
    Ok(keeper.propose_settings(settings)?)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn given(json: serde_json::Value) -> Option<Settings> {
        serde_json::from_value::<GivenSettings>(json)
            .ok()?
            .settings()
    }

    #[test]
    fn reads_the_shape_the_site_writes() {
        let night = serde_json::json!({ "bed": "23:00", "wake": "07:00" });
        let settings = given(serde_json::json!({
            "days": [night, night, night, night, night, night, null],
            "graceMinutes": 15,
            "waitMinutes": 5,
            "unlockMinutes": 15,
            "phrase": "私は眠る時間を削って、いまこのコンピュータを使います",
        }))
        .unwrap();
        let expected = Settings::default();
        assert_eq!(
            settings.schedule,
            expected.schedule.clone().with_day(Weekday::Sun, None)
        );
        assert_eq!(settings.phrase, expected.phrase);
    }

    #[test]
    fn refuses_a_time_not_written_as_hours_and_minutes() {
        let shape = |bed: &str| {
            serde_json::json!({
                "days": [{ "bed": bed, "wake": "07:00" }, null, null, null, null, null, null],
                "graceMinutes": 15,
                "waitMinutes": 5,
                "unlockMinutes": 15,
                "phrase": "0123456789",
            })
        };
        assert!(given(shape("23:00")).is_some());
        assert!(given(shape("23:00:00")).is_none());
        assert!(given(shape("24:00")).is_none());
        assert!(given(shape("3:00")).is_none());
    }
}
