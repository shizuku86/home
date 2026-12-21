//! The devices' hold (制御, docs/device-control.md), as the site's window
//! last read it: held, the screens are covered. 解除する on the covering
//! screen frees this PC at once, and the site's window, asking next, is
//! told to free the devices on the server too; until the server says so,
//! the same hold does not cover again. Kept in memory only: restarting the
//! app forgets it until the site reads it again.

use std::sync::{Mutex, MutexGuard};

use serde::{Deserialize, Serialize};

/// The hold as the server keeps it.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ControlState {
    pub controlled: bool,
    /// When it last changed (ms): each press is a newer one.
    pub changed_at: i64,
}

/// The answer to the site's window.
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct ControlAnswer {
    /// 解除する was pressed here: free this hold (its `changed_at`) on the
    /// server; a newer one is not touched.
    pub release: Option<i64>,
}

#[derive(Default)]
struct Held {
    state: Option<ControlState>,
    /// The hold freed here (its `changed_at`), until the server frees it
    /// or holds again.
    released: Option<i64>,
}

#[derive(Default)]
pub struct ControlCover {
    held: Mutex<Held>,
}

impl ControlCover {
    /// The hold the site read (none: signed out, nothing held).
    pub fn receive(&self, state: Option<ControlState>) -> ControlAnswer {
        let mut held = self.held();
        match state {
            Some(state) if state.controlled => {
                if held.released.is_some_and(|at| at != state.changed_at) {
                    held.released = None;
                }
            }
            _ => held.released = None,
        }
        held.state = state;
        ControlAnswer {
            release: held.released,
        }
    }

    /// 解除する on the covering screen: this PC is free at once.
    pub fn release(&self) {
        let mut held = self.held();
        if let Some(state) = held.state.filter(|state| state.controlled) {
            held.released = Some(state.changed_at);
        }
    }

    /// Whether the screens are covered for the hold.
    pub fn is_on(&self) -> bool {
        let held = self.held();
        held.state
            .is_some_and(|state| state.controlled && held.released != Some(state.changed_at))
    }

    fn held(&self) -> MutexGuard<'_, Held> {
        self.held
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const fn state(controlled: bool, changed_at: i64) -> Option<ControlState> {
        Some(ControlState {
            controlled,
            changed_at,
        })
    }

    #[test]
    fn covers_while_held() {
        let cover = ControlCover::default();
        assert!(!cover.is_on());
        assert_eq!(
            cover.receive(state(true, 1)),
            ControlAnswer { release: None }
        );
        assert!(cover.is_on());
        cover.receive(state(false, 2));
        assert!(!cover.is_on());
    }

    #[test]
    fn frees_here_at_once_and_asks_the_site_to_free_the_rest() {
        let cover = ControlCover::default();
        cover.receive(state(true, 1));
        cover.release();
        assert!(!cover.is_on());
        // The same hold read again does not cover, and is asked to be freed.
        assert_eq!(
            cover.receive(state(true, 1)),
            ControlAnswer { release: Some(1) }
        );
        assert!(!cover.is_on());
        // Freed on the server: nothing more to ask.
        assert_eq!(
            cover.receive(state(false, 2)),
            ControlAnswer { release: None }
        );
        assert!(!cover.is_on());
    }

    #[test]
    fn a_newer_press_holds_again() {
        let cover = ControlCover::default();
        cover.receive(state(true, 1));
        cover.release();
        assert_eq!(
            cover.receive(state(true, 3)),
            ControlAnswer { release: None }
        );
        assert!(cover.is_on());
    }

    #[test]
    fn signed_out_holds_nothing() {
        let cover = ControlCover::default();
        cover.receive(state(true, 1));
        cover.receive(None);
        assert!(!cover.is_on());
        // Nothing held: 解除する frees nothing to remember.
        cover.release();
        assert_eq!(
            cover.receive(state(true, 1)),
            ControlAnswer { release: None }
        );
        assert!(cover.is_on());
    }

    #[test]
    fn reads_the_shape_the_site_sends() {
        let read: ControlState =
            serde_json::from_str(r#"{"controlled":true,"changedAt":42}"#).unwrap();
        assert_eq!(read, state(true, 42).unwrap());
        assert_eq!(
            serde_json::to_string(&ControlAnswer { release: Some(42) }).unwrap(),
            r#"{"release":42}"#
        );
    }
}
