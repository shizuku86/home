//! What the restriction screen shows, built from the rules' phase.

use chrono::NaiveDateTime;
use home_restriction::{Phase, Settings};
use serde::Serialize;

/// The restriction now, for the screen. Times are local, as
/// `2026-12-10T23:15:00`.
#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(
    tag = "phase",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum NightView {
    Free,
    Warning {
        starts_at: String,
    },
    Restricted {
        now: String,
        wake_at: String,
        can_wake: bool,
        unlock_at: Option<String>,
        phrase: String,
        wait_minutes: u32,
        unlock_minutes: u32,
    },
    Unlocked {
        until: String,
    },
}

impl NightView {
    pub fn of(phase: Phase, settings: &Settings, now: NaiveDateTime) -> Self {
        let text = |time: NaiveDateTime| time.format("%Y-%m-%dT%H:%M:%S").to_string();
        match phase {
            Phase::Free => Self::Free,
            Phase::Warning { starts_at } => Self::Warning {
                starts_at: text(starts_at),
            },
            Phase::Restricted { wake_at, unlock_at } => Self::Restricted {
                now: text(now),
                wake_at: text(wake_at),
                can_wake: now >= wake_at,
                unlock_at: unlock_at.map(text),
                phrase: settings.phrase.clone(),
                wait_minutes: settings.wait_minutes,
                unlock_minutes: settings.unlock_minutes,
            },
            Phase::Unlocked { until, .. } => Self::Unlocked { until: text(until) },
        }
    }

    pub fn is_restricted(&self) -> bool {
        matches!(self, Self::Restricted { .. })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn time(text: &str) -> NaiveDateTime {
        NaiveDateTime::parse_from_str(text, "%Y-%m-%dT%H:%M:%S").unwrap()
    }

    #[test]
    fn tells_whether_おはよう_works_yet() {
        let settings = Settings::default();
        let phase = Phase::Restricted {
            wake_at: time("2026-12-11T07:00:00"),
            unlock_at: None,
        };
        let before = NightView::of(phase, &settings, time("2026-12-11T06:59:59"));
        let after = NightView::of(phase, &settings, time("2026-12-11T07:00:00"));
        assert!(matches!(
            before,
            NightView::Restricted {
                can_wake: false,
                ..
            }
        ));
        assert!(matches!(
            after,
            NightView::Restricted { can_wake: true, .. }
        ));
        assert!(after.is_restricted());
    }

    #[test]
    fn writes_the_shape_the_screen_reads() {
        let view = NightView::of(
            Phase::Unlocked {
                until: time("2026-12-11T01:20:00"),
                wake_at: time("2026-12-11T07:00:00"),
            },
            &Settings::default(),
            time("2026-12-11T01:10:00"),
        );
        assert_eq!(
            serde_json::to_string(&view).unwrap(),
            r#"{"phase":"unlocked","until":"2026-12-11T01:20:00"}"#
        );
    }
}
