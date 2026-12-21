//! Whether the screens are covered, and what the restriction screen shows:
//! the night restriction, or else the devices' hold (制御), or else a trial. The ticker and the screen's
//! command both read it from here, so they never disagree.

use std::time::Instant;

use serde::Serialize;

use crate::control_cover::ControlCover;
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
    /// The devices are held (制御).
    pub control: bool,
}

impl CoverView {
    /// The cover now, with the night brought to now first.
    pub fn now(keeper: &NightKeeper, trial: &TrialCover, control: &ControlCover) -> Self {
        keeper.advance();
        Self::of(&keeper.status(), trial, control)
    }

    /// The cover for the night as read (brought to now first).
    pub fn of(night: &NightNow, trial: &TrialCover, control: &ControlCover) -> Self {
        Self {
            night: NightView::of(night.phase, &night.settings, night.now),
            trial_seconds: trial.seconds_left(Instant::now()),
            control: control.is_on(),
        }
    }

    /// The night restriction covers, and so do the hold and a trial;
    /// neither lifts the night.
    pub fn is_covered(&self) -> bool {
        self.night.is_restricted() || self.control || self.trial_seconds.is_some()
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
        let cover = |night, trial_seconds, control| {
            CoverView {
                night,
                trial_seconds,
                control,
            }
            .is_covered()
        };
        assert!(!cover(NightView::Free, None, false));
        assert!(cover(NightView::Free, Some(30), false));
        assert!(cover(NightView::Free, None, true));
        assert!(cover(restricted(), None, false));
        assert!(cover(restricted(), Some(30), true));
    }

    #[test]
    fn writes_the_shape_the_screen_reads() {
        let view = CoverView {
            night: NightView::Free,
            trial_seconds: Some(42),
            control: true,
        };
        assert_eq!(
            serde_json::to_string(&view).unwrap(),
            r#"{"night":{"phase":"free"},"trialSeconds":42,"control":true}"#
        );
    }
}
