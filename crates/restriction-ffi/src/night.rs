use std::sync::{Arc, Mutex, MutexGuard};

use home_restriction::{Event, Settings};

use crate::saved::Saved;
use crate::{NightError, Phase, time};

/// The night restriction of one device: its state and its settings, kept
/// across launches with `save`. Every change returns the events to record,
/// as JSON.
#[derive(uniffi::Object)]
pub struct Night {
    saved: Mutex<Saved>,
}

#[uniffi::export]
impl Night {
    /// From what `save` returned, or new with the default settings. Saved
    /// settings that cannot be used are refused, so a damaged or edited save
    /// cannot ease the restriction.
    #[uniffi::constructor]
    pub fn new(saved: Option<String>) -> Result<Arc<Self>, NightError> {
        let saved: Saved = match saved {
            Some(text) => serde_json::from_str(&text).map_err(|error| NightError::BadSaved {
                reason: error.to_string(),
            })?,
            None => Saved::default(),
        };
        saved
            .settings
            .check()
            .map_err(|error| NightError::BadSaved {
                reason: format!("{error:?}"),
            })?;
        Ok(Arc::new(Self {
            saved: Mutex::new(saved),
        }))
    }

    /// Everything to keep, as JSON.
    pub fn save(&self) -> String {
        serde_json::to_string(&*self.saved()).expect("the state is plain data")
    }

    /// The settings in force at `now`, as JSON.
    pub fn settings(&self, now: String) -> Result<String, NightError> {
        let now = time::parse(&now)?;
        let mut saved = self.saved();
        Ok(serde_json::to_string(saved.settings.current(now)).expect("settings are plain data"))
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
            .saved()
            .settings
            .propose(settings, now)
            .map_err(|error| NightError::BadSettings {
                reason: format!("{error:?}"),
            })?;
        Ok(match change {
            home_restriction::Change::Now => None,
            home_restriction::Change::From(from) => Some(time::format(from)),
        })
    }

    /// Brings the state to `now`.
    pub fn advance(&self, now: String) -> Result<Vec<String>, NightError> {
        self.change(&now, |saved, now, settings| {
            Ok(saved.restriction.advance(now, settings))
        })
    }

    /// おやすみ.
    pub fn sleep(&self, now: String) -> Result<Vec<String>, NightError> {
        self.change(&now, |saved, now, settings| {
            Ok(saved.restriction.sleep(now, settings))
        })
    }

    /// おはよう.
    pub fn wake(&self, now: String) -> Result<Vec<String>, NightError> {
        self.change(&now, |saved, now, settings| {
            Ok(saved.restriction.wake(now, settings)?)
        })
    }

    /// Asks for an emergency unlock with the phrase.
    pub fn ask_unlock(
        &self,
        now: String,
        phrase: String,
        reason: Option<String>,
    ) -> Result<Vec<String>, NightError> {
        self.change(&now, |saved, now, settings| {
            Ok(saved
                .restriction
                .ask_unlock(now, settings, &phrase, reason)?)
        })
    }

    /// Calls off an asked unlock, or ends an open one early.
    pub fn relock(&self, now: String) -> Result<Vec<String>, NightError> {
        self.change(&now, |saved, now, settings| {
            Ok(saved.restriction.relock(now, settings))
        })
    }

    /// What the restriction is at `now`.
    pub fn phase(&self, now: String) -> Result<Phase, NightError> {
        let now = time::parse(&now)?;
        let mut saved = self.saved();
        let settings = saved.settings.current(now).clone();
        Ok(saved.restriction.phase(now, &settings).into())
    }
}

impl Night {
    fn saved(&self) -> MutexGuard<'_, Saved> {
        // A panic while holding the lock leaves plain data behind: use it.
        self.saved
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Runs a change of the restriction with the settings in force at `now`
    /// and returns its events as JSON.
    fn change(
        &self,
        now: &str,
        run: impl FnOnce(&mut Saved, chrono::NaiveDateTime, &Settings) -> Result<Vec<Event>, NightError>,
    ) -> Result<Vec<String>, NightError> {
        let now = time::parse(now)?;
        let mut saved = self.saved();
        let settings = saved.settings.current(now).clone();
        let events = run(&mut saved, now, &settings)?;
        Ok(events
            .iter()
            .map(|event| serde_json::to_string(event).expect("events are plain data"))
            .collect())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Defaults: 23:00 to 07:00, grace 15, wait 5, unlock 15.
    fn night() -> Arc<Night> {
        Night::new(None).unwrap()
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
