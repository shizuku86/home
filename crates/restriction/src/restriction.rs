use chrono::{Duration, NaiveDateTime};
use serde::{Deserialize, Serialize};

use crate::{Event, Nights, Phase, Refusal, Settings, Trigger, WakeTime};

/// How far ahead a wake time holds the restriction after おやすみ: a nap in
/// the afternoon does not wait for the next morning.
const WAKE_WITHIN_HOURS: i64 = 12;

/// The state of the night restriction (docs/windows-app-design.md, 5). It
/// is kept across restarts; every change returns the events to record.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Restriction {
    asleep: Option<Asleep>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
struct Asleep {
    since: NaiveDateTime,
    /// おはよう works from here.
    wake_at: NaiveDateTime,
    unlock: Option<Unlock>,
}

/// An emergency unlock. Only when it started is kept: the wait and the
/// minutes are read from the settings in force, so a stricter change applies
/// to an unlock already asked for or open.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
enum Unlock {
    Waiting { asked_at: NaiveDateTime },
    Open { opened_at: NaiveDateTime },
}

impl Unlock {
    fn ready_at(asked_at: NaiveDateTime, settings: &Settings) -> NaiveDateTime {
        asked_at + Duration::minutes(settings.wait_minutes.into())
    }

    fn until(opened_at: NaiveDateTime, settings: &Settings) -> NaiveDateTime {
        opened_at + Duration::minutes(settings.unlock_minutes.into())
    }
}

impl Restriction {
    /// Brings the state to `now`: starts the night's restriction, holds a
    /// restriction until the night's wake time, opens and closes unlocks.
    pub fn advance(&mut self, now: NaiveDateTime, settings: &Settings) -> Vec<Event> {
        let mut events = Vec::new();
        let night = Nights::of(settings).during(now);
        match (&mut self.asleep, night) {
            // Found late (after a restart): it still started on schedule.
            (None, Some(night)) => {
                self.asleep = Some(Asleep {
                    since: night.starts_at,
                    wake_at: night.wake_at,
                    unlock: None,
                });
                events.push(Event::Slept {
                    at: night.starts_at,
                    by: Trigger::Schedule,
                });
            }
            // An earlier おやすみ runs into the night: it lasts the night.
            (Some(asleep), Some(night)) if asleep.wake_at < night.wake_at => {
                asleep.wake_at = night.wake_at;
            }
            _ => {}
        }
        if let Some(asleep) = &mut self.asleep {
            if let Some(Unlock::Waiting { asked_at }) = asleep.unlock {
                let ready_at = Unlock::ready_at(asked_at, settings);
                if now >= ready_at {
                    asleep.unlock = Some(Unlock::Open {
                        opened_at: ready_at,
                    });
                    events.push(Event::Unlocked {
                        at: ready_at,
                        until: Unlock::until(ready_at, settings),
                    });
                }
            }
            if let Some(Unlock::Open { opened_at }) = asleep.unlock {
                let until = Unlock::until(opened_at, settings);
                if now >= until {
                    asleep.unlock = None;
                    events.push(Event::Relocked { at: until });
                }
            }
        }
        events
    }

    /// Counts the wake time of the restriction on now again with settings
    /// that just came into force: the night on now's wake time, or else the
    /// first within `WAKE_WITHIN_HOURS` of when it started, or else at once
    /// (the night is gone).
    pub fn recount_wake(&mut self, now: NaiveDateTime, settings: &Settings) {
        if let Some(asleep) = &mut self.asleep {
            let nights = Nights::of(settings);
            asleep.wake_at = nights
                .during(now)
                .map(|night| night.wake_at)
                .or_else(|| nights.next_wake(asleep.since, Duration::hours(WAKE_WITHIN_HOURS)))
                .unwrap_or(asleep.since);
        }
    }

    /// おやすみ: the restriction starts now, if it is not on. おはよう then
    /// waits for a wake time within `WAKE_WITHIN_HOURS`, if there is one.
    pub fn sleep(&mut self, now: NaiveDateTime, settings: &Settings) -> Vec<Event> {
        let mut events = self.advance(now, settings);
        if self.asleep.is_none() {
            let wake_at = Nights::of(settings)
                .next_wake(now, Duration::hours(WAKE_WITHIN_HOURS))
                .unwrap_or(now);
            self.asleep = Some(Asleep {
                since: now,
                wake_at,
                unlock: None,
            });
            events.push(Event::Slept {
                at: now,
                by: Trigger::Button,
            });
        }
        events
    }

    /// おはよう: ends the restriction, from its wake time on. A refusal
    /// changes nothing.
    pub fn wake(&mut self, now: NaiveDateTime, settings: &Settings) -> Result<Vec<Event>, Refusal> {
        let mut next = self.clone();
        let mut events = next.advance(now, settings);
        let asleep = next.asleep.as_ref().ok_or(Refusal::NotAsleep)?;
        if now < asleep.wake_at {
            return Err(Refusal::TooEarly {
                from: asleep.wake_at,
            });
        }
        next.asleep = None;
        events.push(Event::Woke { at: now });
        *self = next;
        Ok(events)
    }

    /// Asks for an emergency unlock with the phrase: it opens after the
    /// wait, for the minutes set. A refusal changes nothing.
    pub fn ask_unlock(
        &mut self,
        now: NaiveDateTime,
        settings: &Settings,
        phrase: &str,
        reason: Option<String>,
    ) -> Result<Vec<Event>, Refusal> {
        let mut next = self.clone();
        let mut events = next.advance(now, settings);
        let asleep = next.asleep.as_mut().ok_or(Refusal::NotAsleep)?;
        if asleep.unlock.is_some() {
            return Err(Refusal::Unlocking);
        }
        if phrase.trim() != settings.phrase.trim() {
            return Err(Refusal::WrongPhrase);
        }
        let ready_at = Unlock::ready_at(now, settings);
        asleep.unlock = Some(Unlock::Waiting { asked_at: now });
        events.push(Event::UnlockAsked {
            at: now,
            ready_at,
            until: Unlock::until(ready_at, settings),
            reason: reason.filter(|reason| !reason.trim().is_empty()),
        });
        *self = next;
        Ok(events)
    }

    /// Calls off an asked unlock, or ends an open one early.
    pub fn relock(&mut self, now: NaiveDateTime, settings: &Settings) -> Vec<Event> {
        let mut events = self.advance(now, settings);
        if let Some(asleep) = &mut self.asleep {
            match asleep.unlock.take() {
                Some(Unlock::Waiting { .. }) => events.push(Event::UnlockCancelled { at: now }),
                Some(Unlock::Open { .. }) => events.push(Event::Relocked { at: now }),
                None => {}
            }
        }
        events
    }

    /// The wake time of the sleep at `now`, if it has one: not for a nap,
    /// whose おはよう works at once.
    pub fn wake_time(&self, now: NaiveDateTime, settings: &Settings) -> Option<WakeTime> {
        let mut current = self.clone();
        current.advance(now, settings);
        current
            .asleep
            .filter(|asleep| asleep.wake_at > asleep.since)
            .map(|asleep| WakeTime {
                asleep_since: asleep.since,
                at: asleep.wake_at,
            })
    }

    /// What the restriction is at `now`.
    pub fn phase(&self, now: NaiveDateTime, settings: &Settings) -> Phase {
        let mut current = self.clone();
        current.advance(now, settings);
        match &current.asleep {
            Some(Asleep {
                wake_at,
                unlock: Some(Unlock::Open { opened_at }),
                ..
            }) => Phase::Unlocked {
                until: Unlock::until(*opened_at, settings),
                wake_at: *wake_at,
            },
            Some(Asleep {
                wake_at, unlock, ..
            }) => Phase::Restricted {
                wake_at: *wake_at,
                unlock_at: match unlock {
                    Some(Unlock::Waiting { asked_at }) => {
                        Some(Unlock::ready_at(*asked_at, settings))
                    }
                    _ => None,
                },
            },
            None => match Nights::of(settings).warning(now) {
                Some(night) => Phase::Warning {
                    starts_at: night.starts_at,
                },
                None => Phase::Free,
            },
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Defaults: 23:00 to 07:00, grace 15, wait 5, unlock 15.
    fn time(text: &str) -> NaiveDateTime {
        NaiveDateTime::parse_from_str(text, "%Y-%m-%d %H:%M").unwrap()
    }

    fn phrase() -> String {
        Settings::default().phrase
    }

    #[test]
    fn warns_then_restricts_on_schedule() {
        let settings = Settings::default();
        let mut restriction = Restriction::default();
        assert_eq!(
            restriction.phase(time("2026-12-10 22:00"), &settings),
            Phase::Free
        );
        assert_eq!(
            restriction.phase(time("2026-12-10 22:45"), &settings),
            Phase::Warning {
                starts_at: time("2026-12-10 23:15")
            }
        );
        assert_eq!(
            restriction.advance(time("2026-12-10 23:14"), &settings),
            vec![]
        );
        assert_eq!(
            restriction.advance(time("2026-12-10 23:15"), &settings),
            vec![Event::Slept {
                at: time("2026-12-10 23:15"),
                by: Trigger::Schedule
            }]
        );
        assert_eq!(
            restriction.advance(time("2026-12-10 23:16"), &settings),
            vec![]
        );
    }

    #[test]
    fn dates_a_night_found_late_from_its_start() {
        let settings = Settings::default();
        let mut restriction = Restriction::default();
        assert_eq!(
            restriction.advance(time("2026-12-11 02:00"), &settings),
            vec![Event::Slept {
                at: time("2026-12-10 23:15"),
                by: Trigger::Schedule
            }]
        );
    }

    #[test]
    fn applies_a_stricter_unlock_setting_to_an_asked_unlock() {
        let mut settings = Settings::default();
        let mut restriction = Restriction::default();
        restriction.advance(time("2026-12-10 23:15"), &settings);
        restriction
            .ask_unlock(time("2026-12-11 01:00"), &settings, &phrase(), None)
            .unwrap();
        // The wait grows to 10 minutes: not open at 01:05.
        settings.wait_minutes = 10;
        assert_eq!(
            restriction.advance(time("2026-12-11 01:05"), &settings),
            vec![]
        );
        // The unlock shrinks to 5 minutes: it closes at 01:15.
        settings.unlock_minutes = 5;
        assert_eq!(
            restriction.advance(time("2026-12-11 01:12"), &settings),
            vec![Event::Unlocked {
                at: time("2026-12-11 01:10"),
                until: time("2026-12-11 01:15")
            }]
        );
        assert_eq!(
            restriction.phase(time("2026-12-11 01:14"), &settings),
            Phase::Unlocked {
                until: time("2026-12-11 01:15"),
                wake_at: time("2026-12-11 07:00")
            }
        );
        assert_eq!(
            restriction.advance(time("2026-12-11 01:15"), &settings),
            vec![Event::Relocked {
                at: time("2026-12-11 01:15")
            }]
        );
    }

    #[test]
    fn wakes_only_from_the_wake_time() {
        let settings = Settings::default();
        let mut restriction = Restriction::default();
        restriction.advance(time("2026-12-10 23:15"), &settings);
        assert_eq!(
            restriction.wake(time("2026-12-11 06:59"), &settings),
            Err(Refusal::TooEarly {
                from: time("2026-12-11 07:00")
            })
        );
        assert_eq!(
            restriction.wake(time("2026-12-11 07:00"), &settings),
            Ok(vec![Event::Woke {
                at: time("2026-12-11 07:00")
            }])
        );
        assert_eq!(
            restriction.phase(time("2026-12-11 07:01"), &settings),
            Phase::Free
        );
    }

    #[test]
    fn stays_restricted_past_the_wake_time_until_woken() {
        let settings = Settings::default();
        let mut restriction = Restriction::default();
        restriction.advance(time("2026-12-10 23:15"), &settings);
        assert!(matches!(
            restriction.phase(time("2026-12-11 10:00"), &settings),
            Phase::Restricted { .. }
        ));
    }

    #[test]
    fn sleeps_early_and_waits_for_the_morning() {
        let settings = Settings::default();
        let mut restriction = Restriction::default();
        assert_eq!(
            restriction.sleep(time("2026-12-10 21:00"), &settings),
            vec![Event::Slept {
                at: time("2026-12-10 21:00"),
                by: Trigger::Button
            }]
        );
        // Pressing again does nothing, and the night does not start twice.
        assert_eq!(
            restriction.sleep(time("2026-12-10 21:05"), &settings),
            vec![]
        );
        assert_eq!(
            restriction.advance(time("2026-12-10 23:15"), &settings),
            vec![]
        );
        assert!(matches!(
            restriction.wake(time("2026-12-11 01:00"), &settings),
            Err(Refusal::TooEarly { .. })
        ));
    }

    #[test]
    fn lets_a_nap_end_any_time_until_the_night() {
        let settings = Settings::default();
        let mut restriction = Restriction::default();
        restriction.sleep(time("2026-12-10 14:00"), &settings);
        assert!(
            restriction
                .clone()
                .wake(time("2026-12-10 14:30"), &settings)
                .is_ok()
        );
        // Not woken before the night: the night holds it until the morning.
        restriction.advance(time("2026-12-10 23:15"), &settings);
        assert_eq!(
            restriction.wake(time("2026-12-10 23:30"), &settings),
            Err(Refusal::TooEarly {
                from: time("2026-12-11 07:00")
            })
        );
    }

    #[test]
    fn unlocks_after_the_wait_for_the_minutes_set() {
        let settings = Settings::default();
        let mut restriction = Restriction::default();
        restriction.advance(time("2026-12-10 23:15"), &settings);
        assert_eq!(
            restriction.ask_unlock(
                time("2026-12-11 01:00"),
                &settings,
                "違う文です。違う文です。",
                None
            ),
            Err(Refusal::WrongPhrase)
        );
        assert_eq!(
            restriction.ask_unlock(
                time("2026-12-11 01:00"),
                &settings,
                &format!(" {} ", phrase()),
                Some("提出物".into())
            ),
            Ok(vec![Event::UnlockAsked {
                at: time("2026-12-11 01:00"),
                ready_at: time("2026-12-11 01:05"),
                until: time("2026-12-11 01:20"),
                reason: Some("提出物".into())
            }])
        );
        assert_eq!(
            restriction.ask_unlock(time("2026-12-11 01:01"), &settings, &phrase(), None),
            Err(Refusal::Unlocking)
        );
        assert_eq!(
            restriction.phase(time("2026-12-11 01:04"), &settings),
            Phase::Restricted {
                wake_at: time("2026-12-11 07:00"),
                unlock_at: Some(time("2026-12-11 01:05"))
            }
        );
        assert_eq!(
            restriction.phase(time("2026-12-11 01:05"), &settings),
            Phase::Unlocked {
                until: time("2026-12-11 01:20"),
                wake_at: time("2026-12-11 07:00")
            }
        );
        assert_eq!(
            restriction.advance(time("2026-12-11 01:30"), &settings),
            vec![
                Event::Unlocked {
                    at: time("2026-12-11 01:05"),
                    until: time("2026-12-11 01:20")
                },
                Event::Relocked {
                    at: time("2026-12-11 01:20")
                }
            ]
        );
    }

    #[test]
    fn calls_off_or_ends_an_unlock() {
        let settings = Settings::default();
        let mut restriction = Restriction::default();
        restriction.advance(time("2026-12-10 23:15"), &settings);
        restriction
            .ask_unlock(time("2026-12-11 01:00"), &settings, &phrase(), None)
            .unwrap();
        assert_eq!(
            restriction.relock(time("2026-12-11 01:02"), &settings),
            vec![Event::UnlockCancelled {
                at: time("2026-12-11 01:02")
            }]
        );
        restriction
            .ask_unlock(time("2026-12-11 02:00"), &settings, &phrase(), None)
            .unwrap();
        assert_eq!(
            restriction.relock(time("2026-12-11 02:10"), &settings),
            vec![
                Event::Unlocked {
                    at: time("2026-12-11 02:05"),
                    until: time("2026-12-11 02:20")
                },
                Event::Relocked {
                    at: time("2026-12-11 02:10")
                }
            ]
        );
        assert_eq!(
            restriction.relock(time("2026-12-11 02:11"), &settings),
            vec![]
        );
    }

    #[test]
    fn refuses_without_a_restriction() {
        let settings = Settings::default();
        let mut restriction = Restriction::default();
        let now = time("2026-12-10 15:00");
        assert_eq!(restriction.wake(now, &settings), Err(Refusal::NotAsleep));
        assert_eq!(
            restriction.ask_unlock(now, &settings, &phrase(), None),
            Err(Refusal::NotAsleep)
        );
    }

    #[test]
    fn keeps_its_state_across_a_restart() {
        let settings = Settings::default();
        let mut restriction = Restriction::default();
        restriction.advance(time("2026-12-10 23:15"), &settings);
        restriction
            .ask_unlock(time("2026-12-11 01:00"), &settings, &phrase(), None)
            .unwrap();
        let saved = serde_json::to_string(&restriction).unwrap();
        let restored: Restriction = serde_json::from_str(&saved).unwrap();
        assert_eq!(restored, restriction);
    }

    #[test]
    fn has_a_wake_time_for_a_night_but_not_for_a_nap() {
        let settings = Settings::default();
        let mut restriction = Restriction::default();
        assert_eq!(
            restriction.wake_time(time("2026-12-10 22:00"), &settings),
            None
        );
        restriction.sleep(time("2026-12-10 22:00"), &settings);
        assert_eq!(
            restriction.wake_time(time("2026-12-10 23:30"), &settings),
            Some(WakeTime {
                asleep_since: time("2026-12-10 22:00"),
                at: time("2026-12-11 07:00"),
            })
        );
        restriction
            .wake(time("2026-12-11 07:01"), &settings)
            .unwrap();
        assert_eq!(
            restriction.wake_time(time("2026-12-11 07:02"), &settings),
            None
        );
        // A nap in the afternoon: no wake time within reach.
        restriction.sleep(time("2026-12-11 13:00"), &settings);
        assert_eq!(
            restriction.wake_time(time("2026-12-11 13:10"), &settings),
            None
        );
        // The night found on schedule after a restart has one.
        let found = Restriction::default();
        assert_eq!(
            found.wake_time(time("2026-12-12 01:00"), &settings),
            Some(WakeTime {
                asleep_since: time("2026-12-11 23:15"),
                at: time("2026-12-12 07:00"),
            })
        );
    }
}
