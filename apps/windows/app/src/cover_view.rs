//! Whether the screens are covered, and what the restriction screen shows:
//! the night restriction, or else a trial. The ticker and the screen's
//! command both read it from here, so they never disagree.

use std::time::Instant;

use serde::Serialize;

use crate::night_keeper::NightKeeper;
use crate::night_now::NightNow;
use crate::night_view::NightView;
use crate::trial_cover::TrialCover;

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CoverView {
    pub night: NightView,
    /// The seconds left of a trial, or `None` when no trial is on.
    pub trial_seconds: Option<u64>,
}

impl CoverView {
    /// The cover now, with the night brought to now first.
    pub fn now(keeper: &NightKeeper, trial: &TrialCover) -> Self {
        keeper.advance();
        Self::of(&keeper.status(), trial)
    }

    /// The cover for the night as read (brought to now first).
    pub fn of(night: &NightNow, trial: &TrialCover) -> Self {
        Self {
            night: NightView::of(night.phase, &night.settings, night.now),
            trial_seconds: trial.seconds_left(Instant::now()),
        }
    }

    /// The night restriction covers, and so does a trial; a trial never
    /// lifts the night.
    pub fn is_covered(&self) -> bool {
        self.night.is_restricted() || self.trial_seconds.is_some()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn restricted() -> NightView {
        NightView::Restricted {
            now: "2026-12-11T01:00:00".into(),
            wake_at: "2026-12-11T07:00:00".into(),
            can_wake: false,
            unlock_at: None,
            phrase: String::new(),
            wait_minutes: 5,
            unlock_minutes: 15,
        }
    }

    #[test]
    fn covers_for_the_night_or_a_trial() {
        let cover = |night, trial_seconds| {
            CoverView {
                night,
                trial_seconds,
            }
            .is_covered()
        };
        assert!(!cover(NightView::Free, None));
        assert!(cover(NightView::Free, Some(30)));
        assert!(cover(restricted(), None));
        assert!(cover(restricted(), Some(30)));
    }

    #[test]
    fn writes_the_shape_the_screen_reads() {
        let view = CoverView {
            night: NightView::Free,
            trial_seconds: Some(42),
        };
        assert_eq!(
            serde_json::to_string(&view).unwrap(),
            r#"{"night":{"phase":"free"},"trialSeconds":42}"#
        );
    }
}
