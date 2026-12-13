use chrono::{Duration, NaiveDateTime};
use serde::{Deserialize, Serialize};

use crate::{Settings, SettingsError, eases};

/// How long an easing change waits.
pub const EASING_DELAY_HOURS: i64 = 24;

/// The settings in force, and an easing change waiting for its time.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct SettingsBook {
    current: Settings,
    pending: Option<Pending>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
struct Pending {
    settings: Settings,
    from: NaiveDateTime,
}

/// When a proposed change takes effect.
#[derive(Debug, PartialEq, Eq)]
pub enum Change {
    Now,
    From(NaiveDateTime),
}

impl SettingsBook {
    pub fn new(current: Settings) -> Self {
        Self {
            current,
            pending: None,
        }
    }

    /// The settings in force at `now`.
    pub fn current(&mut self, now: NaiveDateTime) -> &Settings {
        self.apply_due(now);
        &self.current
    }

    /// Puts a waiting change in force once its time has come; whether it
    /// did.
    pub fn apply_due(&mut self, now: NaiveDateTime) -> bool {
        match self.pending.take_if(|pending| pending.from <= now) {
            Some(pending) => {
                self.current = pending.settings;
                true
            }
            None => false,
        }
    }

    /// Whether the settings in force and the waiting ones can be used: a
    /// book read back from storage is checked before it is trusted.
    pub fn check(&self) -> Result<(), SettingsError> {
        self.current.check()?;
        match &self.pending {
            Some(pending) => pending.settings.check(),
            None => Ok(()),
        }
    }

    /// The waiting change and when it takes effect.
    pub fn pending(&self) -> Option<(&Settings, NaiveDateTime)> {
        self.pending
            .as_ref()
            .map(|pending| (&pending.settings, pending.from))
    }

    /// Takes new settings: a change that eases the restriction waits a day
    /// (`EASING_DELAY_HOURS`), any other takes effect now. The newest change
    /// replaces a waiting one; the same change again keeps its time, so
    /// handing the settings over again and again does not put it off.
    pub fn propose(&mut self, new: Settings, now: NaiveDateTime) -> Result<Change, SettingsError> {
        new.check()?;
        self.current(now);
        if let Some(pending) = self.pending.as_ref().filter(|p| p.settings == new) {
            return Ok(Change::From(pending.from));
        }
        if eases(&self.current, &new) {
            let from = now + Duration::hours(EASING_DELAY_HOURS);
            self.pending = Some(Pending {
                settings: new,
                from,
            });
            Ok(Change::From(from))
        } else {
            self.current = new;
            self.pending = None;
            Ok(Change::Now)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn time(text: &str) -> NaiveDateTime {
        NaiveDateTime::parse_from_str(text, "%Y-%m-%d %H:%M").unwrap()
    }

    fn with(change: impl FnOnce(&mut Settings)) -> Settings {
        let mut settings = Settings::default();
        change(&mut settings);
        settings
    }

    #[test]
    fn applies_a_stricter_change_now() {
        let mut book = SettingsBook::new(Settings::default());
        let stricter = with(|s| s.wait_minutes = 10);
        assert_eq!(
            book.propose(stricter.clone(), time("2026-12-10 22:00")),
            Ok(Change::Now)
        );
        assert_eq!(book.current(time("2026-12-10 22:00")), &stricter);
    }

    #[test]
    fn makes_an_easing_change_wait_a_day() {
        let mut book = SettingsBook::new(Settings::default());
        let easier = with(|s| s.grace_minutes = 60);
        assert_eq!(
            book.propose(easier.clone(), time("2026-12-10 22:00")),
            Ok(Change::From(time("2026-12-11 22:00")))
        );
        assert_eq!(book.current(time("2026-12-11 21:59")), &Settings::default());
        assert_eq!(book.pending().map(|(s, _)| s), Some(&easier));
        assert_eq!(book.current(time("2026-12-11 22:00")), &easier);
        assert_eq!(book.pending(), None);
    }

    #[test]
    fn lets_a_later_change_replace_a_waiting_one() {
        let mut book = SettingsBook::new(Settings::default());
        book.propose(with(|s| s.grace_minutes = 60), time("2026-12-10 22:00"))
            .unwrap();
        assert_eq!(
            book.propose(Settings::default(), time("2026-12-10 22:05")),
            Ok(Change::Now)
        );
        assert_eq!(book.pending(), None);
        assert_eq!(book.current(time("2026-12-12 00:00")), &Settings::default());
    }

    #[test]
    fn keeps_the_time_of_the_same_change_given_again() {
        let mut book = SettingsBook::new(Settings::default());
        let easier = with(|s| s.grace_minutes = 60);
        book.propose(easier.clone(), time("2026-12-10 22:00"))
            .unwrap();
        assert_eq!(
            book.propose(easier.clone(), time("2026-12-11 21:00")),
            Ok(Change::From(time("2026-12-11 22:00")))
        );
        assert_eq!(book.current(time("2026-12-11 22:00")), &easier);
        assert_eq!(
            book.propose(easier, time("2026-12-11 22:01")),
            Ok(Change::Now)
        );
    }

    #[test]
    fn checks_the_settings_in_force_and_the_waiting_ones() {
        let mut book = SettingsBook::new(Settings::default());
        assert_eq!(book.check(), Ok(()));
        book.pending = Some(Pending {
            settings: with(|s| s.wait_minutes = 0),
            from: time("2026-12-11 22:00"),
        });
        assert_eq!(book.check(), Err(SettingsError::Wait));
        let book = SettingsBook::new(with(|s| s.phrase = "短い".into()));
        assert_eq!(book.check(), Err(SettingsError::Phrase));
    }

    #[test]
    fn refuses_settings_that_cannot_be_used() {
        let mut book = SettingsBook::new(Settings::default());
        let wrong = with(|s| s.wait_minutes = 0);
        assert_eq!(
            book.propose(wrong, time("2026-12-10 22:00")),
            Err(SettingsError::Wait)
        );
    }
}
