//! What the ringing window shows.

use serde::Serialize;

use crate::clock;
use crate::ring::{Ring, RingKind};

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RingView {
    pub key: String,
    pub kind: RingKind,
    /// アラーム, タイマー or 起床アラーム
    pub title: &'static str,
    pub name: String,
    /// `07:00`: when it was to ring.
    pub due: String,
    pub snooze_minutes: u32,
    /// The wake alarm's: `07:00`, when おはよう works.
    pub wake_from: Option<String>,
    /// The wake alarm's: whether おはよう works now.
    pub can_wake: bool,
}

impl RingView {
    /// What shows of `ring` at `now` (ms).
    pub fn of(ring: &Ring, now: i64) -> Self {
        let time = |at: i64| clock::wall(at).format("%H:%M").to_string();
        Self {
            key: ring.key.clone(),
            kind: ring.kind,
            title: match ring.kind {
                RingKind::Alarm => "アラーム",
                RingKind::Timer => "タイマー",
                RingKind::Wake => "起床アラーム",
            },
            name: ring.name.clone(),
            due: time(ring.due),
            snooze_minutes: ring.snooze_minutes,
            wake_from: ring.wake_at.map(time),
            can_wake: ring.wake_at.is_some_and(|at| now >= at),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tells_when_おはよう_works_for_the_wake_alarm() {
        let wake_at = clock::now_millis() / 60_000 * 60_000;
        let ring = Ring {
            key: "wake:1".into(),
            kind: RingKind::Wake,
            id: String::new(),
            name: String::new(),
            sound: "bell".into(),
            snooze_minutes: 5,
            once: false,
            due: wake_at - 600_000,
            wake_at: Some(wake_at),
            started_at: None,
        };
        let before = RingView::of(&ring, wake_at - 1);
        assert_eq!(before.title, "起床アラーム");
        assert_eq!(
            before.wake_from,
            Some(clock::wall(wake_at).format("%H:%M").to_string())
        );
        assert!(!before.can_wake);
        assert!(RingView::of(&ring, wake_at).can_wake);
        let alarm = Ring {
            kind: RingKind::Alarm,
            wake_at: None,
            ..ring
        };
        let view = RingView::of(&alarm, wake_at);
        assert_eq!((view.wake_from, view.can_wake), (None, false));
    }
}
