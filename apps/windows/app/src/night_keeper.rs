//! The night restriction as the app sees it. With the service installed
//! (`apps/windows/service`), the service owns it and is asked over the
//! pipe; without it, the app keeps it itself in its data folder. Either
//! way the same rules (`home_night::NightFile`) decide.

use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard};

use chrono::NaiveDateTime;
use home_night::event_log::Pending;
use home_night::night_file::NightFile;
use home_night::night_request::{NightAnswer, NightRequest};
use home_night::pipe_client;
use home_restriction::{Change, Phase, Settings, WakeTime};

use crate::clock;
use crate::night_error::NightError;

/// The restriction, the settings in force and the wake time.
#[derive(Clone)]
struct Said {
    phase: Phase,
    settings: Settings,
    wake: Option<WakeTime>,
}

pub struct NightKeeper {
    local: NightFile,
    via_service: AtomicBool,
    /// What the service said last, for a moment it cannot be reached.
    last: Mutex<Option<Said>>,
}

impl NightKeeper {
    pub fn open(folder: &Path, via_service: bool) -> Self {
        Self {
            local: NightFile::open(folder),
            via_service: AtomicBool::new(via_service),
            last: Mutex::new(None),
        }
    }

    /// Whether the service is installed (checked every 10 seconds).
    pub fn set_service(&self, installed: bool) {
        self.via_service.store(installed, Ordering::Relaxed);
    }

    fn via_service(&self) -> bool {
        self.via_service.load(Ordering::Relaxed)
    }

    /// Brings the state to now (the service does so itself).
    pub fn advance(&self) {
        if !self.via_service() {
            self.local.advance(clock::now());
        }
    }

    /// おやすみ.
    pub fn sleep(&self) {
        if self.via_service() {
            let _ = self.ask(&NightRequest::Sleep);
        } else {
            self.local.sleep(clock::now());
        }
    }

    /// おはよう.
    pub fn wake(&self) -> Result<(), NightError> {
        if self.via_service() {
            self.change(&NightRequest::Wake)
        } else {
            self.local.wake(clock::now()).map_err(NightError::Refused)
        }
    }

    /// Asks for an emergency unlock with the phrase.
    pub fn ask_unlock(&self, phrase: &str, reason: Option<String>) -> Result<(), NightError> {
        if self.via_service() {
            self.change(&NightRequest::AskUnlock {
                phrase: phrase.into(),
                reason,
            })
        } else {
            self.local
                .ask_unlock(clock::now(), phrase, reason)
                .map_err(NightError::Refused)
        }
    }

    /// Calls off an asked unlock, or ends an open one early.
    pub fn relock(&self) {
        if self.via_service() {
            let _ = self.ask(&NightRequest::Relock);
        } else {
            self.local.relock(clock::now());
        }
    }

    /// What the restriction is now, with the settings in force.
    pub fn phase(&self) -> (Phase, Settings, NaiveDateTime) {
        let (said, now) = self.said();
        (said.phase, said.settings, now)
    }

    /// The wake time of the sleep on now, for the wake alarm.
    pub fn wake_time(&self) -> Option<WakeTime> {
        self.said().0.wake
    }

    /// The restriction now. The service out of reach: what it said last
    /// (nothing yet: no restriction, as before it was installed).
    fn said(&self) -> (Said, NaiveDateTime) {
        let now = clock::now();
        if !self.via_service() {
            let (phase, settings) = self.local.phase(now);
            let wake = self.local.wake_time(now);
            return (
                Said {
                    phase,
                    settings,
                    wake,
                },
                now,
            );
        }
        // Asked before the lock is taken: a slow answer holds up no one
        // else reading what was said last.
        let answer = self.ask(&NightRequest::Status);
        let mut last = self.last();
        if let Some(NightAnswer::Status {
            phase,
            settings,
            wake,
            ..
        }) = answer
        {
            *last = Some(Said {
                phase,
                settings,
                wake,
            });
        }
        let said = last.clone().unwrap_or_else(|| Said {
            phase: Phase::Free,
            settings: Settings::without_nights(),
            wake: None,
        });
        (said, now)
    }

    /// The events to write to the sleep records, and the ids to check
    /// (the service out of reach: none this time).
    pub fn pending_events(&self) -> Pending {
        if !self.via_service() {
            return self.local.events().pending();
        }
        match self.ask(&NightRequest::PendingEvents) {
            Some(NightAnswer::Events { pending }) => pending,
            _ => Pending::default(),
        }
    }

    /// Of the ids handed over (`checked`, and the events), the ones the
    /// sleep records have.
    pub fn events_seen(&self, checked: Vec<String>, held: Vec<String>) {
        if self.via_service() {
            let _ = self.ask(&NightRequest::EventsSeen { checked, held });
        } else {
            self.local.events().seen_on_server(&checked, &held);
        }
    }

    /// Takes the night settings saved in the sleep records; answers when
    /// they take effect (none: now). An easing change waits a day.
    pub fn propose_settings(
        &self,
        settings: Settings,
    ) -> Result<Option<NaiveDateTime>, NightError> {
        if !self.via_service() {
            return match self.local.propose_settings(clock::now(), settings) {
                Ok(Change::Now) => Ok(None),
                Ok(Change::From(from)) => Ok(Some(from)),
                Err(_) => Err(NightError::BadSettings),
            };
        }
        match self.ask(&NightRequest::ProposeSettings { settings }) {
            Some(NightAnswer::SettingsTaken { from }) => Ok(from),
            Some(NightAnswer::SettingsRefused) => Err(NightError::BadSettings),
            _ => Err(NightError::Unreachable),
        }
    }

    /// Whether the restriction is on now, or only lifted for an emergency
    /// unlock: the app may not quit then.
    pub fn is_asleep(&self) -> bool {
        matches!(
            self.phase().0,
            Phase::Restricted { .. } | Phase::Unlocked { .. }
        )
    }

    fn ask(&self, request: &NightRequest) -> Option<NightAnswer> {
        pipe_client::ask(request)
            .inspect_err(|error| eprintln!("the service could not be asked: {error}"))
            .ok()
    }

    fn change(&self, request: &NightRequest) -> Result<(), NightError> {
        match self.ask(request) {
            Some(NightAnswer::Done) => Ok(()),
            Some(NightAnswer::Refused { refusal }) => Err(NightError::Refused(refusal)),
            _ => Err(NightError::Unreachable),
        }
    }

    fn last(&self) -> MutexGuard<'_, Option<Said>> {
        self.last
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_the_night_itself_without_the_service() {
        let folder = std::env::temp_dir().join(format!("home-keeper-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let keeper = NightKeeper::open(&folder, false);
        // No times set: おやすみ, then おはよう at once.
        keeper.sleep();
        assert!(keeper.is_asleep());
        keeper.wake().unwrap();
        assert!(!keeper.is_asleep());
        assert_eq!(keeper.propose_settings(Settings::default()), Ok(None));
        assert_eq!(keeper.phase().1, Settings::default());
        std::fs::remove_dir_all(&folder).unwrap();
    }
}
