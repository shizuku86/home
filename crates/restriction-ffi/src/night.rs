use std::sync::{Arc, Mutex, MutexGuard};

use home_restriction::{Change, Event, LoadError, NightState, Refusal, Settings};

use crate::{NightError, Phase, time};

/// The night restriction of one device (`home_restriction::NightState`),
/// kept across launches with `save`. Every change returns the events to
/// record, as JSON. A new one restricts nothing until settings with times
/// are proposed.
#[derive(uniffi::Object)]
pub struct Night {
    state: Mutex<NightState>,
}

/// The suggested settings (23:00 to 07:00 every day, grace 15, wait 5,
/// unlock 15), as JSON: a start for the settings screen.
#[uniffi::export]
pub fn default_settings() -> String {
    serde_json::to_string(&Settings::default()).expect("settings are plain data")
}

#[uniffi::export]
impl Night {
    /// From what `save` returned, or new. Saved settings that cannot be used
    /// are refused, so a damaged or edited save cannot ease the restriction.
    #[uniffi::constructor]
    pub fn new(saved: Option<String>) -> Result<Arc<Self>, NightError> {
        let state = match saved {
            Some(text) => NightState::from_json(&text).map_err(|error| NightError::BadSaved {
                reason: match error {
                    LoadError::Json(reason) => reason,
                    LoadError::Settings(error) => format!("{error:?}"),
                },
            })?,
            None => NightState::default(),
        };
        Ok(Arc::new(Self {
            state: Mutex::new(state),
        }))
    }

    /// Everything to keep, as JSON.
    pub fn save(&self) -> String {
        self.state().to_json()
    }

    /// The settings in force at `now`, as JSON.
    pub fn settings(&self, now: String) -> Result<String, NightError> {
        let now = time::parse(&now)?;
        Ok(serde_json::to_string(self.state().settings(now)).expect("settings are plain data"))
    }

    /// Takes new settings (JSON). Returns when they take effect if they ease
    /// the restriction (a day later), or nothing if they are in force now.
    pub fn propose_settings(
        &self,
        settings: String,
        now: String,
    ) -> Result<Option<String>, NightError> {
        let now = time::parse(&now)?;
        let settings: Settings =
            serde_json::from_str(&settings).map_err(|error| NightError::BadSettings {
                reason: error.to_string(),
            })?;
        let change = self
            .state()
            .propose_settings(settings, now)
            .map_err(|error| NightError::BadSettings {
                reason: format!("{error:?}"),
            })?;
        Ok(match change {
            Change::Now => None,
            Change::From(from) => Some(time::format(from)),
        })
    }

    /// Brings the state to `now`.
    pub fn advance(&self, now: String) -> Result<Vec<String>, NightError> {
        let now = time::parse(&now)?;
        Ok(json(self.state().advance(now)))
    }

    /// おやすみ.
    pub fn sleep(&self, now: String) -> Result<Vec<String>, NightError> {
        let now = time::parse(&now)?;
        Ok(json(self.state().sleep(now)))
    }

    /// おはよう.
    pub fn wake(&self, now: String) -> Result<Vec<String>, NightError> {
        let now = time::parse(&now)?;
        refused(self.state().wake(now))
    }

    /// Asks for an emergency unlock with the phrase.
    pub fn ask_unlock(
        &self,
        now: String,
        phrase: String,
        reason: Option<String>,
    ) -> Result<Vec<String>, NightError> {
        let now = time::parse(&now)?;
        refused(self.state().ask_unlock(now, &phrase, reason))
    }

    /// Calls off an asked unlock, or ends an open one early.
    pub fn relock(&self, now: String) -> Result<Vec<String>, NightError> {
        let now = time::parse(&now)?;
        Ok(json(self.state().relock(now)))
    }

    /// What the restriction is at `now`.
    pub fn phase(&self, now: String) -> Result<Phase, NightError> {
        let now = time::parse(&now)?;
        Ok(self.state().phase(now).into())
    }
}

impl Night {
    fn state(&self) -> MutexGuard<'_, NightState> {
        // A panic while holding the lock leaves plain data behind: use it.
        self.state
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

/// Events as JSON.
fn json(events: Vec<Event>) -> Vec<String> {
    events
        .iter()
        .map(|event| serde_json::to_string(event).expect("events are plain data"))
        .collect()
}

fn refused(result: Result<Vec<Event>, Refusal>) -> Result<Vec<String>, NightError> {
    Ok(json(result?))
}

#[cfg(test)]
mod tests {
    use super::*;

    // With the suggested settings: 23:00 to 07:00, grace 15.
    fn night() -> Arc<Night> {
        let night = Night::new(None).unwrap();
        night
            .propose_settings(default_settings(), "2026-12-10T12:00:00".into())
            .unwrap();
        night
    }

    #[test]
    fn restricts_nothing_until_settings_are_proposed() {
        let night = Night::new(None).unwrap();
        assert_eq!(night.advance("2026-12-11T02:00:00".into()), Ok(vec![]));
        assert_eq!(night.phase("2026-12-11T02:00:00".into()), Ok(Phase::Free));
    }

    #[test]
    fn restricts_on_schedule_and_records_it() {
        let night = night();
        assert_eq!(night.phase("2026-12-10T22:00:00".into()), Ok(Phase::Free));
        assert_eq!(
            night.advance("2026-12-10T23:15:00".into()),
            Ok(vec![
                r#"{"kind":"slept","at":"2026-12-10T23:15:00","by":"schedule"}"#.into()
            ])
        );
        assert_eq!(
            night.phase("2026-12-10T23:30:00".into()),
            Ok(Phase::Restricted {
                wake_at: "2026-12-11T07:00:00".into(),
                unlock_at: None
            })
        );
    }

    #[test]
    fn refuses_an_early_wake() {
        let night = night();
        night.sleep("2026-12-10T22:00:00".into()).unwrap();
        assert_eq!(
            night.wake("2026-12-11T06:00:00".into()),
            Err(NightError::TooEarly {
                from: "2026-12-11T07:00:00".into()
            })
        );
    }

    #[test]
    fn keeps_its_state_across_launches() {
        let night = night();
        night.sleep("2026-12-10T22:00:00".into()).unwrap();
        let restored = Night::new(Some(night.save())).unwrap();
        assert_eq!(restored.save(), night.save());
        assert!(matches!(
            Night::new(Some("{}".into())),
            Err(NightError::BadSaved { .. })
        ));
    }

    #[test]
    fn refuses_saved_settings_that_cannot_be_used() {
        let night = night();
        let mut saved: serde_json::Value = serde_json::from_str(&night.save()).unwrap();
        saved["settings"]["current"]["wait_minutes"] = 0.into();
        assert!(matches!(
            Night::new(Some(saved.to_string())),
            Err(NightError::BadSaved { .. })
        ));
    }

    #[test]
    fn delays_easing_settings() {
        let night = night();
        let now = "2026-12-10T20:00:00".to_string();
        let mut settings: serde_json::Value =
            serde_json::from_str(&night.settings(now.clone()).unwrap()).unwrap();
        settings["grace_minutes"] = 30.into();
        assert_eq!(
            night.propose_settings(settings.to_string(), now),
            Ok(Some("2026-12-11T20:00:00".into()))
        );
    }

    #[test]
    fn refuses_bad_text() {
        let night = night();
        assert!(matches!(
            night.advance("tonight".into()),
            Err(NightError::BadTime { .. })
        ));
        assert!(matches!(
            night.propose_settings("{}".into(), "2026-12-10T20:00:00".into()),
            Err(NightError::BadSettings { .. })
        ));
    }
}
