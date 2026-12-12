//! Which presses of the newest sleep record this PC has followed, and what
//! to do about the next one: an おやすみ not yet followed restricts the PC,
//! an おはよう asks the rules to end the restriction. Pure, with the time
//! given, so it is tested at any hour.
//!
//! The rules still decide: an おはよう before the wake time is refused and
//! asked again with the next record handed over, so the PC opens at the
//! wake time; a press more than 12 hours old, or in the future, is not
//! followed (a record left open for days does not restrict the PC).

use serde::{Deserialize, Serialize};

use crate::sleep_state::{SleepMark, SleepState};

/// A press older than this is not followed.
const FRESH: i64 = 12 * 60 * 60_000;
/// A press this far ahead of the PC's clock is still taken (clocks drift).
const AHEAD: i64 = 5 * 60_000;

#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SleepFollow {
    user: Option<String>,
    record: Option<String>,
    slept_at: Option<i64>,
    woke_at: Option<i64>,
    /// The おはよう `woke_at` was followed (or found nothing to end).
    woke: bool,
}

/// What to do now.
#[derive(Debug, PartialEq, Eq)]
pub enum SleepAct {
    Sleep,
    Wake,
}

impl SleepFollow {
    /// Takes the state handed over at `now`; what to do about it. After
    /// `Wake`, tell `woke` whether the rules took it.
    pub fn take(&mut self, state: &SleepState, now: i64) -> Option<SleepAct> {
        if self.user.as_deref() != Some(state.user.as_str()) {
            // Another user's presses say nothing about this one's.
            *self = Self {
                user: Some(state.user.clone()),
                ..Self::default()
            };
        }
        let record = state.record.as_ref()?;
        let fresh = |at: i64| at <= now + AHEAD && now - at <= FRESH;
        let same = self.record.as_deref() == Some(record.id.as_str());
        if let Some(woke_at) = record.woke_at {
            let followed = same && self.woke_at == Some(woke_at) && self.woke;
            self.keep(record, followed);
            return (!followed && fresh(woke_at)).then_some(SleepAct::Wake);
        }
        let slept_at = record.slept_at?;
        let followed = same && self.slept_at == Some(slept_at);
        self.keep(record, false);
        (!followed && fresh(slept_at)).then_some(SleepAct::Sleep)
    }

    /// Whether the rules took the おはよう last asked for: refused for being
    /// early, it is asked again next time.
    pub fn woke(&mut self, taken: bool) {
        self.woke = taken;
    }

    fn keep(&mut self, record: &SleepMark, woke: bool) {
        self.record = Some(record.id.clone());
        self.slept_at = record.slept_at;
        self.woke_at = record.woke_at;
        self.woke = woke;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const HOUR: i64 = 60 * 60_000;
    const NOW: i64 = 1_800_000_000_000;

    fn state(id: &str, slept_at: Option<i64>, woke_at: Option<i64>) -> SleepState {
        SleepState {
            user: "u1".into(),
            record: Some(SleepMark {
                id: id.into(),
                slept_at,
                woke_at,
            }),
        }
    }

    #[test]
    fn follows_an_おやすみ_once() {
        let mut follow = SleepFollow::default();
        let night = state("r1", Some(NOW - 60_000), None);
        assert_eq!(follow.take(&night, NOW), Some(SleepAct::Sleep));
        assert_eq!(follow.take(&night, NOW + 60_000), None);
        // The same press handed over after a restart of the page.
        assert_eq!(follow.clone().take(&night, NOW + 120_000), None);
    }

    #[test]
    fn asks_an_early_おはよう_again_until_the_rules_take_it() {
        let mut follow = SleepFollow::default();
        follow.take(&state("r1", Some(NOW - HOUR), None), NOW - HOUR);
        let morning = state("r1", Some(NOW - HOUR), Some(NOW));
        assert_eq!(follow.take(&morning, NOW), Some(SleepAct::Wake));
        follow.woke(false);
        assert_eq!(follow.take(&morning, NOW + 60_000), Some(SleepAct::Wake));
        follow.woke(true);
        assert_eq!(follow.take(&morning, NOW + 120_000), None);
    }

    #[test]
    fn leaves_old_and_future_presses_alone() {
        let mut follow = SleepFollow::default();
        // Exactly 12 hours old: followed; a moment older: not.
        assert_eq!(
            follow
                .clone()
                .take(&state("r0", Some(NOW - 12 * HOUR), None), NOW),
            Some(SleepAct::Sleep)
        );
        assert_eq!(
            follow.take(&state("r0", Some(NOW - 12 * HOUR - 1), None), NOW),
            None
        );
        assert_eq!(
            follow.take(&state("r1", Some(NOW - 13 * HOUR), None), NOW),
            None
        );
        assert_eq!(follow.take(&state("r2", Some(NOW + HOUR), None), NOW), None);
        assert_eq!(
            follow.take(
                &state("r3", Some(NOW - 20 * HOUR), Some(NOW - 13 * HOUR)),
                NOW
            ),
            None
        );
        // A little ahead (another device's clock): taken.
        assert_eq!(
            follow.take(&state("r4", Some(NOW + 60_000), None), NOW),
            Some(SleepAct::Sleep)
        );
    }

    #[test]
    fn follows_a_new_night_and_a_changed_time() {
        let mut follow = SleepFollow::default();
        follow.take(&state("r1", Some(NOW - HOUR), None), NOW);
        assert_eq!(
            follow.take(&state("r1", Some(NOW - 30 * 60_000), None), NOW),
            Some(SleepAct::Sleep)
        );
        assert_eq!(
            follow.take(&state("r2", Some(NOW), None), NOW),
            Some(SleepAct::Sleep)
        );
    }

    #[test]
    fn starts_over_for_another_user_and_waits_for_a_record() {
        let mut follow = SleepFollow::default();
        let night = state("r1", Some(NOW), None);
        follow.take(&night, NOW);
        let other = SleepState {
            user: "u2".into(),
            ..night.clone()
        };
        assert_eq!(follow.take(&other, NOW), Some(SleepAct::Sleep));
        let none = SleepState {
            user: "u2".into(),
            record: None,
        };
        assert_eq!(follow.take(&none, NOW), None);
        // A record with neither time does nothing.
        assert_eq!(follow.take(&state("r9", None, None), NOW), None);
    }
}
