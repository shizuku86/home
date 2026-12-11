//! The night restriction of this PC: its state and settings, saved in the
//! app's data folder, and the events to record. Until the service (W3) owns
//! the state, the app keeps it.

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use chrono::NaiveDateTime;
use home_restriction::{Event, NightState, Phase, Refusal, Settings};

use crate::clock;

pub struct NightKeeper {
    state: Mutex<NightState>,
    file: PathBuf,
    log: PathBuf,
}

impl NightKeeper {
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
            log: folder.join("events.jsonl"),
        }
    }

    /// Brings the state to now.
    pub fn advance(&self) {
        self.change(|state, now| Ok(state.advance(now)))
            .expect("advancing is never refused");
    }

    /// おやすみ.
    pub fn sleep(&self) {
        self.change(|state, now| Ok(state.sleep(now)))
            .expect("おやすみ is never refused");
    }

    /// おはよう.
    pub fn wake(&self) -> Result<(), Refusal> {
        self.change(|state, now| state.wake(now))
    }

    /// Asks for an emergency unlock with the phrase.
    pub fn ask_unlock(&self, phrase: &str, reason: Option<String>) -> Result<(), Refusal> {
        self.change(|state, now| state.ask_unlock(now, phrase, reason))
    }

    /// Calls off an asked unlock, or ends an open one early.
    pub fn relock(&self) {
        self.change(|state, now| Ok(state.relock(now)))
            .expect("relocking is never refused");
    }

    /// What the restriction is now, with the settings in force.
    pub fn phase(&self) -> (Phase, Settings, NaiveDateTime) {
        let now = clock::now();
        let mut state = self.state();
        let phase = state.phase(now);
        (phase, state.settings(now).clone(), now)
    }

    fn state(&self) -> MutexGuard<'_, NightState> {
        self.state
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Runs a change now; if it did anything, records its events and saves.
    fn change(
        &self,
        run: impl FnOnce(&mut NightState, NaiveDateTime) -> Result<Vec<Event>, Refusal>,
    ) -> Result<(), Refusal> {
        let mut state = self.state();
        let before = state.clone();
        let events = run(&mut state, clock::now())?;
        if *state != before {
            self.record(&events);
            self.save(&state);
        }
        Ok(())
    }

    /// Adds the events to the local record (sent to the server from W4).
    fn record(&self, events: &[Event]) {
        if events.is_empty() {
            return;
        }
        let Ok(mut log) = OpenOptions::new().create(true).append(true).open(&self.log) else {
            return;
        };
        for event in events {
            let line = serde_json::to_string(event).expect("events are plain data");
            let _ = writeln!(log, "{line}");
        }
    }

    /// Saves the state: written beside the file, then put in its place.
    fn save(&self, state: &NightState) {
        let next = self.file.with_extension("json.next");
        if fs::write(&next, state.to_json()).is_ok() {
            let _ = fs::rename(&next, &self.file);
        }
    }
}
