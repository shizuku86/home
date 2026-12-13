use chrono::NaiveDateTime;
use serde::{Deserialize, Serialize};

use crate::{
    Change, Event, LoadError, Phase, Refusal, Restriction, Settings, SettingsBook, SettingsError,
    WakeTime,
};

/// Everything one device keeps about the night restriction: its state and
/// its settings, saved as JSON across launches. Each change uses the
/// settings in force at its time and returns the events to record.
///
/// A new one has no night on any day (`Settings::without_nights`): nothing
/// is restricted until times are set.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct NightState {
    restriction: Restriction,
    settings: SettingsBook,
}

impl Default for NightState {
    fn default() -> Self {
        Self {
            restriction: Restriction::default(),
            settings: SettingsBook::new(Settings::without_nights()),
        }
    }
}

impl NightState {
    /// From what `to_json` wrote. Settings that cannot be used are refused,
    /// so a damaged or edited save cannot ease the restriction.
    pub fn from_json(text: &str) -> Result<Self, LoadError> {
        let state: Self =
            serde_json::from_str(text).map_err(|error| LoadError::Json(error.to_string()))?;
        state.settings.check().map_err(LoadError::Settings)?;
        Ok(state)
    }

    /// Everything to keep, as JSON.
    pub fn to_json(&self) -> String {
        serde_json::to_string(self).expect("the state is plain data")
    }

    /// The settings in force at `now`.
    pub fn settings(&mut self, now: NaiveDateTime) -> &Settings {
        self.settings_now(now);
        self.settings.current(now)
    }

    /// The settings in force at `now`. When a waiting change has just come
    /// into force, the restriction on now counts its wake time again with
    /// it, so an eased night ends when the change says.
    fn settings_now(&mut self, now: NaiveDateTime) -> Settings {
        let applied = self.settings.apply_due(now);
        let settings = self.settings.current(now).clone();
        if applied {
            self.restriction.recount_wake(now, &settings);
        }
        settings
    }

    /// An easing change waiting for its time, and that time.
    pub fn pending_settings(&self) -> Option<(&Settings, NaiveDateTime)> {
        self.settings.pending()
    }

    /// Takes new settings (`SettingsBook::propose`).
    pub fn propose_settings(
        &mut self,
        settings: Settings,
        now: NaiveDateTime,
    ) -> Result<Change, SettingsError> {
        // Settings that cannot be used change nothing. Otherwise a waiting
        // change whose time has come goes in force here first, so the night
        // on is counted again with it.
        settings.check()?;
        self.settings_now(now);
        self.settings.propose(settings, now)
    }

    /// Brings the state to `now` (`Restriction::advance`).
    pub fn advance(&mut self, now: NaiveDateTime) -> Vec<Event> {
        let settings = self.settings_now(now);
        self.restriction.advance(now, &settings)
    }

    /// おやすみ.
    pub fn sleep(&mut self, now: NaiveDateTime) -> Vec<Event> {
        let settings = self.settings_now(now);
        self.restriction.sleep(now, &settings)
    }

    /// おはよう.
    pub fn wake(&mut self, now: NaiveDateTime) -> Result<Vec<Event>, Refusal> {
        let settings = self.settings_now(now);
        self.restriction.wake(now, &settings)
    }

    /// Asks for an emergency unlock with the phrase.
    pub fn ask_unlock(
        &mut self,
        now: NaiveDateTime,
        phrase: &str,
        reason: Option<String>,
    ) -> Result<Vec<Event>, Refusal> {
        let settings = self.settings_now(now);
        self.restriction.ask_unlock(now, &settings, phrase, reason)
    }

    /// Calls off an asked unlock, or ends an open one early.
    pub fn relock(&mut self, now: NaiveDateTime) -> Vec<Event> {
        let settings = self.settings_now(now);
        self.restriction.relock(now, &settings)
    }

    /// What the restriction is at `now`.
    pub fn phase(&mut self, now: NaiveDateTime) -> Phase {
        let settings = self.settings_now(now);
        self.restriction.phase(now, &settings)
    }

    /// The wake time of the sleep at `now` (`Restriction::wake_time`).
    pub fn wake_time(&mut self, now: NaiveDateTime) -> Option<WakeTime> {
        let settings = self.settings_now(now);
        self.restriction.wake_time(now, &settings)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn time(text: &str) -> NaiveDateTime {
        NaiveDateTime::parse_from_str(text, "%Y-%m-%d %H:%M").unwrap()
    }

    #[test]
    fn restricts_nothing_until_times_are_set() {
        let mut state = NightState::default();
        assert_eq!(state.advance(time("2026-12-11 02:00")), vec![]);
        assert_eq!(state.phase(time("2026-12-11 02:00")), Phase::Free);
        // おやすみ still works, and with no wake time it ends any time.
        state.sleep(time("2026-12-11 02:00"));
        assert!(state.wake(time("2026-12-11 02:01")).is_ok());
    }

    #[test]
    fn restricts_once_times_are_set() {
        let mut state = NightState::default();
        assert_eq!(
            state.propose_settings(Settings::default(), time("2026-12-10 12:00")),
            Ok(Change::Now)
        );
        assert_eq!(state.advance(time("2026-12-10 23:15")).len(), 1);
        assert!(matches!(
            state.wake(time("2026-12-11 06:00")),
            Err(Refusal::TooEarly { .. })
        ));
    }

    #[test]
    fn ends_a_night_on_the_eased_times_once_they_are_in_force() {
        use crate::NightTimes;
        use chrono::{NaiveTime, Weekday};
        let at = |h| NaiveTime::from_hms_opt(h, 0, 0).unwrap();
        let mut state = NightState::default();
        state
            .propose_settings(Settings::default(), time("2026-12-09 12:00"))
            .unwrap();
        // 2026-12-10 is a Thursday: in the night's restriction, the wake
        // time is made earlier on Friday, and Saturday loses its night.
        state.advance(time("2026-12-10 23:15"));
        let mut easier = Settings::default();
        easier.schedule = easier
            .schedule
            .with_day(Weekday::Fri, Some(NightTimes::new(at(23), at(6))))
            .with_day(Weekday::Sat, None);
        assert_eq!(
            state.propose_settings(easier, time("2026-12-11 01:00")),
            Ok(Change::From(time("2026-12-12 01:00")))
        );
        assert!(state.wake(time("2026-12-11 06:30")).is_err());
        state.wake(time("2026-12-11 07:00")).unwrap();
        // Friday night: the restriction started with the old wake time
        // (07:00); the change comes into force at 01:00.
        state.advance(time("2026-12-11 23:15"));
        assert!(matches!(
            state.wake(time("2026-12-12 00:59")),
            Err(Refusal::TooEarly { from }) if from == time("2026-12-12 07:00")
        ));
        assert!(matches!(
            state.wake(time("2026-12-12 05:59")),
            Err(Refusal::TooEarly { from }) if from == time("2026-12-12 06:00")
        ));
        state.wake(time("2026-12-12 06:00")).unwrap();
        // Saturday has no night now.
        assert_eq!(state.phase(time("2026-12-13 01:00")), Phase::Free);
    }

    #[test]
    fn recounts_the_night_when_the_change_comes_in_force_as_it_is_given_again() {
        use crate::NightTimes;
        use chrono::{NaiveTime, Weekday};
        let at = |h| NaiveTime::from_hms_opt(h, 0, 0).unwrap();
        let mut state = NightState::default();
        state
            .propose_settings(Settings::default(), time("2026-12-09 12:00"))
            .unwrap();
        let mut easier = Settings::default();
        easier.schedule = easier
            .schedule
            .with_day(Weekday::Thu, Some(NightTimes::new(at(23), at(6))));
        state
            .propose_settings(easier.clone(), time("2026-12-10 00:00"))
            .unwrap();
        state.advance(time("2026-12-10 23:15"));
        // The site hands the same settings over as the change comes in.
        assert_eq!(
            state.propose_settings(easier, time("2026-12-11 00:00")),
            Ok(Change::Now)
        );
        assert!(state.wake(time("2026-12-11 06:00")).is_ok());
    }

    #[test]
    fn changes_nothing_for_settings_that_cannot_be_used() {
        let mut state = NightState::default();
        state
            .propose_settings(Settings::default(), time("2026-12-09 12:00"))
            .unwrap();
        let easier = Settings {
            grace_minutes: 60,
            ..Settings::default()
        };
        state
            .propose_settings(easier, time("2026-12-10 00:00"))
            .unwrap();
        let before = state.to_json();
        let wrong = Settings {
            wait_minutes: 0,
            ..Settings::default()
        };
        assert_eq!(
            state.propose_settings(wrong, time("2026-12-11 00:00")),
            Err(SettingsError::Wait)
        );
        assert_eq!(state.to_json(), before);
    }

    #[test]
    fn ends_a_night_whose_day_lost_it_once_the_change_is_in_force() {
        use chrono::Weekday;
        let mut state = NightState::default();
        state
            .propose_settings(Settings::default(), time("2026-12-09 12:00"))
            .unwrap();
        state.advance(time("2026-12-10 23:15"));
        let mut easier = Settings::default();
        easier.schedule = easier.schedule.with_day(Weekday::Fri, None);
        state
            .propose_settings(easier, time("2026-12-10 23:30"))
            .unwrap();
        state.wake(time("2026-12-11 07:00")).unwrap();
        // おやすみ on Friday before the change: held to Saturday 07:00
        // until the change comes into force at 23:30, then free to end.
        state.sleep(time("2026-12-11 23:00"));
        assert!(state.wake(time("2026-12-11 23:29")).is_err());
        assert!(state.wake(time("2026-12-11 23:30")).is_ok());
    }

    #[test]
    fn keeps_its_state_across_launches() {
        let mut state = NightState::default();
        state.sleep(time("2026-12-10 22:00"));
        assert_eq!(NightState::from_json(&state.to_json()), Ok(state));
        assert!(matches!(
            NightState::from_json("{}"),
            Err(LoadError::Json(_))
        ));
    }

    #[test]
    fn refuses_saved_settings_that_cannot_be_used() {
        let state = NightState::default();
        let mut saved: serde_json::Value = serde_json::from_str(&state.to_json()).unwrap();
        saved["settings"]["current"]["wait_minutes"] = 0.into();
        assert_eq!(
            NightState::from_json(&saved.to_string()),
            Err(LoadError::Settings(SettingsError::Wait))
        );
    }
}
