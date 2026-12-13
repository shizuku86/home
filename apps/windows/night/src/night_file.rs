//! The night restriction of this PC, saved in a folder: its state and
//! settings (`night.json`), and the events to record (`events.jsonl`).
//! The service keeps it under ProgramData; without the service, the app
//! keeps it in its own data folder. Every change takes the time.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use chrono::NaiveDateTime;
use home_restriction::{
    Change, Event, NightState, Phase, Refusal, Settings, SettingsError, WakeTime,
};

use crate::event_log::{EventLog, Happening};

pub struct NightFile {
    state: Mutex<NightState>,
    file: PathBuf,
    events: EventLog,
}

impl NightFile {
    /// The state saved in `folder`, or a new one (no night on any day).
    pub fn open(folder: &Path) -> Self {
        let file = folder.join("night.json");
        let state = fs::read_to_string(&file)
            .ok()
            .and_then(|text| NightState::from_json(&text).ok())
            .unwrap_or_default();
        Self {
            state: Mutex::new(state),
            file,
            events: EventLog::open(folder),
        }
    }

    /// Brings the state to `now`.
    pub fn advance(&self, now: NaiveDateTime) {
        self.change(now, |state, now| Ok(state.advance(now)))
            .expect("advancing is never refused");
    }

    /// おやすみ.
    pub fn sleep(&self, now: NaiveDateTime) {
        self.change(now, |state, now| Ok(state.sleep(now)))
            .expect("おやすみ is never refused");
    }

    /// おはよう.
    pub fn wake(&self, now: NaiveDateTime) -> Result<(), Refusal> {
        self.change(now, |state, now| state.wake(now))
    }

    /// Asks for an emergency unlock with the phrase.
    pub fn ask_unlock(
        &self,
        now: NaiveDateTime,
        phrase: &str,
        reason: Option<String>,
    ) -> Result<(), Refusal> {
        self.change(now, |state, now| state.ask_unlock(now, phrase, reason))
    }

    /// Calls off an asked unlock, or ends an open one early.
    pub fn relock(&self, now: NaiveDateTime) {
        self.change(now, |state, now| Ok(state.relock(now)))
            .expect("relocking is never refused");
    }

    /// Takes new settings: an easing change waits a day, any other takes
    /// effect now (`SettingsBook::propose`). Saved if anything changed.
    pub fn propose_settings(
        &self,
        now: NaiveDateTime,
        settings: Settings,
    ) -> Result<Change, SettingsError> {
        let mut state = self.state();
        let before = state.clone();
        let change = state.propose_settings(settings, now)?;
        if *state != before {
            self.save(&state);
        }
        Ok(change)
    }

    /// What the restriction is at `now`, with the settings in force.
    pub fn phase(&self, now: NaiveDateTime) -> (Phase, Settings) {
        let mut state = self.state();
        let phase = state.phase(now);
        (phase, state.settings(now).clone())
    }

    /// The wake time of the sleep at `now`, for the wake alarm.
    pub fn wake_time(&self, now: NaiveDateTime) -> Option<WakeTime> {
        self.state().wake_time(now)
    }

    /// The events kept with the state.
    pub fn events(&self) -> &EventLog {
        &self.events
    }

    fn state(&self) -> MutexGuard<'_, NightState> {
        self.state
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Runs a change; if it did anything, records its events and saves.
    fn change(
        &self,
        now: NaiveDateTime,
        run: impl FnOnce(&mut NightState, NaiveDateTime) -> Result<Vec<Event>, Refusal>,
    ) -> Result<(), Refusal> {
        let mut state = self.state();
        let before = state.clone();
        let events = run(&mut state, now)?;
        if *state != before {
            if let Err(error) = self.events.add(events.into_iter().map(Happening::Rule)) {
                eprintln!("the events could not be recorded: {error}");
            }
            self.save(&state);
        }
        Ok(())
    }

    /// Saves the state: written beside the file, then put in its place
    /// (`fs::rename` replaces the old file on Windows too).
    fn save(&self, state: &NightState) {
        let next = self.file.with_extension("json.next");
        let saved = fs::write(&next, state.to_json()).and_then(|()| fs::rename(&next, &self.file));
        if let Err(error) = saved {
            eprintln!("the night state could not be saved: {error}");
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
    fn saves_over_the_last_save() {
        let folder = std::env::temp_dir().join(format!("home-night-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        let night = NightFile::open(&folder);
        let now = time("2026-12-12 23:00");
        // No times set: おやすみ, then おはよう at once.
        night.sleep(now);
        let restricted = |night: &NightFile| matches!(night.phase(now).0, Phase::Restricted { .. });
        assert!(restricted(&NightFile::open(&folder)));
        night.wake(now).unwrap();
        assert!(!restricted(&NightFile::open(&folder)));
        let log = fs::read_to_string(folder.join("events.jsonl")).unwrap();
        assert_eq!(log.lines().count(), 2);
        fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn keeps_the_settings_it_takes() {
        let folder =
            std::env::temp_dir().join(format!("home-night-settings-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        let night = NightFile::open(&folder);
        let now = time("2026-12-12 20:00");
        // From no night at all, times take effect at once.
        assert_eq!(
            night.propose_settings(now, Settings::default()),
            Ok(Change::Now)
        );
        assert_eq!(NightFile::open(&folder).phase(now).1, Settings::default());
        let short = Settings {
            phrase: "短い".into(),
            ..Settings::default()
        };
        assert_eq!(
            night.propose_settings(now, short),
            Err(SettingsError::Phrase)
        );
        fs::remove_dir_all(&folder).unwrap();
    }
}
