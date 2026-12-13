//! What the app asks the service over the pipe, and the answers. The
//! service's rules decide every change (docs/windows-app-design.md 3): a
//! request can do no more than the app's own buttons.

use chrono::NaiveDateTime;
use home_restriction::{Change, Phase, Refusal, Settings, WakeTime};
use serde::{Deserialize, Serialize};

use crate::event_log::Pending;
use crate::night_file::NightFile;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum NightRequest {
    Status,
    Sleep,
    Wake,
    AskUnlock {
        phrase: String,
        reason: Option<String>,
    },
    Relock,
    /// The events the server does not have yet.
    PendingEvents,
    /// Of the ids handed over, the ones the server has.
    EventsSeen {
        checked: Vec<String>,
        held: Vec<String>,
    },
    /// The night settings saved in the sleep records.
    ProposeSettings {
        settings: Settings,
    },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum NightAnswer {
    /// The restriction now, with the settings in force, the service's
    /// time and the wake time of the sleep on (none: awake, or a nap).
    Status {
        phase: Phase,
        settings: Settings,
        now: NaiveDateTime,
        #[serde(default)]
        wake: Option<WakeTime>,
    },
    Done,
    Refused {
        refusal: Refusal,
    },
    Events {
        pending: Pending,
    },
    /// The settings were taken: in force now (`from` none), or from
    /// `from` for a change that eases the restriction.
    SettingsTaken {
        from: Option<NaiveDateTime>,
    },
    /// The settings cannot be used.
    SettingsRefused,
}

/// The longest phrase or reason taken.
const LONGEST_TEXT: usize = 2000;

impl NightRequest {
    /// Answers on `night` at `now`. A change brings the state to `now`
    /// first, like the app's buttons.
    pub fn answer(self, night: &NightFile, now: NaiveDateTime) -> NightAnswer {
        night.advance(now);
        let done = |result: Result<(), Refusal>| match result {
            Ok(()) => NightAnswer::Done,
            Err(refusal) => NightAnswer::Refused { refusal },
        };
        match self {
            Self::Status => {
                let (phase, settings) = night.phase(now);
                NightAnswer::Status {
                    phase,
                    settings,
                    now,
                    wake: night.wake_time(now),
                }
            }
            Self::Sleep => {
                night.sleep(now);
                NightAnswer::Done
            }
            Self::Wake => done(night.wake(now)),
            Self::AskUnlock { phrase, reason } => {
                if phrase.len() > LONGEST_TEXT
                    || reason
                        .as_ref()
                        .is_some_and(|reason| reason.len() > LONGEST_TEXT)
                {
                    return done(Err(Refusal::WrongPhrase));
                }
                done(night.ask_unlock(now, &phrase, reason))
            }
            Self::Relock => {
                night.relock(now);
                NightAnswer::Done
            }
            Self::PendingEvents => NightAnswer::Events {
                pending: night.events().pending(),
            },
            Self::EventsSeen { checked, held } => {
                night.events().seen_on_server(&checked, &held);
                NightAnswer::Done
            }
            Self::ProposeSettings { settings } => match night.propose_settings(now, settings) {
                Ok(Change::Now) => NightAnswer::SettingsTaken { from: None },
                Ok(Change::From(from)) => NightAnswer::SettingsTaken { from: Some(from) },
                Err(_) => NightAnswer::SettingsRefused,
            },
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn time(text: &str) -> NaiveDateTime {
        NaiveDateTime::parse_from_str(text, "%Y-%m-%d %H:%M").unwrap()
    }

    #[test]
    fn answers_with_the_rules() {
        let folder =
            std::env::temp_dir().join(format!("home-night-request-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let night = NightFile::open(&folder);
        let now = time("2026-12-12 23:00");
        assert!(matches!(
            NightRequest::Wake.answer(&night, now),
            NightAnswer::Refused {
                refusal: Refusal::NotAsleep
            }
        ));
        assert_eq!(NightRequest::Sleep.answer(&night, now), NightAnswer::Done);
        assert!(matches!(
            NightRequest::Status.answer(&night, now),
            NightAnswer::Status {
                phase: Phase::Restricted { .. },
                ..
            }
        ));
        // Without times, おやすみ is a nap: no wake time for the alarm.
        assert!(matches!(
            NightRequest::Status.answer(&night, now),
            NightAnswer::Status { wake: None, .. }
        ));
        assert_eq!(
            NightRequest::ProposeSettings {
                settings: Settings::default()
            }
            .answer(&night, now),
            NightAnswer::SettingsTaken { from: None }
        );
        // Once the night begins, the nap lasts it, up to its wake time.
        assert!(matches!(
            NightRequest::Status.answer(&night, time("2026-12-12 23:30")),
            NightAnswer::Status { wake: Some(wake), .. } if wake.at == time("2026-12-13 07:00")
        ));
        let long = NightRequest::AskUnlock {
            phrase: "a".repeat(LONGEST_TEXT + 1),
            reason: None,
        };
        assert!(matches!(
            long.answer(&night, now),
            NightAnswer::Refused {
                refusal: Refusal::WrongPhrase
            }
        ));
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn makes_an_easing_change_wait() {
        let folder =
            std::env::temp_dir().join(format!("home-night-propose-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let night = NightFile::open(&folder);
        let now = time("2026-12-12 20:00");
        let propose = |settings: Settings| NightRequest::ProposeSettings { settings };
        assert_eq!(
            propose(Settings::default()).answer(&night, now),
            NightAnswer::SettingsTaken { from: None }
        );
        let easier = Settings {
            grace_minutes: 60,
            ..Settings::default()
        };
        assert_eq!(
            propose(easier).answer(&night, now),
            NightAnswer::SettingsTaken {
                from: Some(time("2026-12-13 20:00"))
            }
        );
        let wrong = Settings {
            wait_minutes: 0,
            ..Settings::default()
        };
        assert_eq!(
            propose(wrong).answer(&night, now),
            NightAnswer::SettingsRefused
        );
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn writes_the_shape_both_sides_read() {
        let request = NightRequest::AskUnlock {
            phrase: "p".into(),
            reason: None,
        };
        let text = serde_json::to_string(&request).unwrap();
        assert_eq!(text, r#"{"kind":"askUnlock","phrase":"p","reason":null}"#);
        assert_eq!(
            serde_json::from_str::<NightRequest>(&text).unwrap(),
            request
        );
    }
}
