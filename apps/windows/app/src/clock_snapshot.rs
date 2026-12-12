//! The clock the site's window hands over (`clock_changed`): the user's
//! alarms and running timers, decrypted there, and the vault's version.
//! The app keeps them to ring on its own (docs/clock-design.md 4.2).
//! The changes made here (stopping a timer, 1分延ばす, a one-time alarm
//! rung) wait as actions until the site's window saves them in the vault.

use serde::{Deserialize, Serialize};

/// The most alarms or timers taken: a larger snapshot is refused.
pub const MOST_ITEMS: usize = 500;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClockSnapshot {
    pub user: String,
    /// The vault's version (a number, as text): an older one is not taken.
    pub version: String,
    pub alarms: Vec<AlarmItem>,
    pub timers: Vec<TimerItem>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AlarmItem {
    pub id: String,
    /// `07:30`, on the PC's wall clock.
    pub time: String,
    /// The days it repeats (0 = Sunday); none: once, on `date`.
    pub days: Vec<u8>,
    /// `2026-12-13`
    pub date: Option<String>,
    pub name: String,
    pub sound: String,
    pub snooze_minutes: u32,
    pub on: bool,
    /// When it was made or changed (ms): nothing earlier rings.
    pub since: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimerItem {
    pub id: String,
    pub name: String,
    /// When it ends (ms); none while paused.
    pub ends_at: Option<i64>,
}

/// A change made here, for the site's window to save in the vault.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClockAction {
    pub id: String,
    #[serde(flatten)]
    pub change: ClockChange,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum ClockChange {
    /// Stopped, or ended unanswered: off every device.
    StopTimer { timer: String },
    /// 1分延ばす: rings again at `ends_at`.
    TimerEndsAt { timer: String, ends_at: i64 },
    /// A one-time alarm, rung: turned off.
    AlarmOff { alarm: String },
}

impl ClockSnapshot {
    /// Whether it is small enough to take.
    pub fn fits(&self) -> bool {
        self.alarms.len() <= MOST_ITEMS && self.timers.len() <= MOST_ITEMS
    }

    /// Whether it is older than `kept` (the same user's).
    pub fn is_older_than(&self, kept: &ClockSnapshot) -> bool {
        match (self.version.parse::<u128>(), kept.version.parse::<u128>()) {
            (Ok(new), Ok(old)) => new < old,
            _ => false,
        }
    }

    /// Applies a change made here; one to an item no longer there does
    /// nothing.
    pub fn apply(&mut self, change: &ClockChange) {
        match change {
            ClockChange::StopTimer { timer } => self.timers.retain(|t| &t.id != timer),
            ClockChange::TimerEndsAt { timer, ends_at } => {
                for t in self.timers.iter_mut().filter(|t| &t.id == timer) {
                    t.ends_at = Some(*ends_at);
                }
            }
            ClockChange::AlarmOff { alarm } => {
                for a in self.alarms.iter_mut().filter(|a| &a.id == alarm) {
                    a.on = false;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn snapshot(version: &str) -> ClockSnapshot {
        ClockSnapshot {
            user: "u".into(),
            version: version.into(),
            alarms: vec![],
            timers: vec![TimerItem {
                id: "t".into(),
                name: String::new(),
                ends_at: Some(5),
            }],
        }
    }

    #[test]
    fn reads_what_the_site_sends() {
        let sent = r#"{"user":"u","version":"12","alarms":[{"id":"a","time":"07:00","days":[1],"date":null,"name":"朝","sound":"bell","snoozeMinutes":5,"on":true,"since":1}],"timers":[{"id":"t","name":"","endsAt":null}]}"#;
        let read: ClockSnapshot = serde_json::from_str(sent).unwrap();
        assert_eq!(read.alarms[0].snooze_minutes, 5);
        assert_eq!(read.timers[0].ends_at, None);
        let action = ClockAction {
            id: "1".into(),
            change: ClockChange::TimerEndsAt {
                timer: "t".into(),
                ends_at: 9,
            },
        };
        assert_eq!(
            serde_json::to_string(&action).unwrap(),
            r#"{"id":"1","kind":"timerEndsAt","timer":"t","endsAt":9}"#
        );
    }

    #[test]
    fn compares_versions_as_numbers() {
        assert!(snapshot("9").is_older_than(&snapshot("10")));
        assert!(!snapshot("10").is_older_than(&snapshot("10")));
    }

    #[test]
    fn a_change_to_a_missing_item_does_nothing() {
        let mut kept = snapshot("1");
        kept.apply(&ClockChange::TimerEndsAt {
            timer: "t".into(),
            ends_at: 70,
        });
        assert_eq!(kept.timers[0].ends_at, Some(70));
        kept.apply(&ClockChange::StopTimer { timer: "x".into() });
        assert_eq!(kept.timers.len(), 1);
        kept.apply(&ClockChange::StopTimer { timer: "t".into() });
        assert!(kept.timers.is_empty());
    }
}
