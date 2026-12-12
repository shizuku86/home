//! The sleep the site's window hands over (`sleep_changed`): the user's
//! newest sleep record, decrypted there, so おやすみ and おはよう pressed on
//! a phone reach this PC (docs/windows-app-design.md 4).

use serde::{Deserialize, Serialize};

use crate::clock_snapshot::LONGEST_ID;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SleepState {
    pub user: String,
    /// The newest record; none while there is none.
    pub record: Option<SleepMark>,
}

/// One sleep record: when the user slept and woke (ms), either may be
/// missing.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SleepMark {
    pub id: String,
    pub slept_at: Option<i64>,
    pub woke_at: Option<i64>,
}

impl SleepState {
    /// Whether it is in the shape and size the page sends.
    pub fn fits(&self) -> bool {
        let id = |text: &str| (1..=LONGEST_ID).contains(&text.len());
        id(&self.user) && self.record.as_ref().is_none_or(|record| id(&record.id))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_the_page_sends() {
        let state: SleepState = serde_json::from_str(
            r#"{"user":"u1","record":{"id":"r1","sleptAt":1000,"wokeAt":null}}"#,
        )
        .unwrap();
        assert_eq!(
            state.record,
            Some(SleepMark {
                id: "r1".into(),
                slept_at: Some(1000),
                woke_at: None,
            })
        );
        assert!(state.fits());
    }

    #[test]
    fn refuses_empty_or_long_ids() {
        let state = |user: &str, id: &str| SleepState {
            user: user.into(),
            record: Some(SleepMark {
                id: id.into(),
                slept_at: None,
                woke_at: None,
            }),
        };
        assert!(!state("", "r").fits());
        assert!(!state("u", "").fits());
        assert!(!state("u", &"r".repeat(LONGEST_ID + 1)).fits());
        assert!(
            SleepState {
                user: "u".into(),
                record: None
            }
            .fits()
        );
    }
}
