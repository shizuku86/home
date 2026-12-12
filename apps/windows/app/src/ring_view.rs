//! What the ringing window shows.

use serde::Serialize;

use crate::clock;
use crate::ring::{Ring, RingKind};

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RingView {
    pub key: String,
    pub kind: RingKind,
    /// アラーム or タイマー
    pub title: &'static str,
    pub name: String,
    /// `07:00`: when it was to ring.
    pub due: String,
    pub snooze_minutes: u32,
}

impl RingView {
    pub fn of(ring: &Ring) -> Self {
        Self {
            key: ring.key.clone(),
            kind: ring.kind,
            title: match ring.kind {
                RingKind::Alarm => "アラーム",
                RingKind::Timer => "タイマー",
            },
            name: ring.name.clone(),
            due: clock::wall(ring.due).format("%H:%M").to_string(),
            snooze_minutes: ring.snooze_minutes,
        }
    }
}
