//! Follows the sleep records on this PC: the state the site's window hands
//! over goes through `SleepFollow`, and what it asks for goes to the night
//! restriction, whose rules decide. What was followed is saved, wrapped
//! with DPAPI like the clock, so a restart does not follow a press again.

use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use home_restriction::Refusal;

use crate::night_error::NightError;
use crate::night_keeper::NightKeeper;
use crate::sealed_file;
use crate::sleep_follow::{SleepAct, SleepFollow};
use crate::sleep_state::SleepState;

pub struct SleepLink {
    follow: Mutex<SleepFollow>,
    file: PathBuf,
}

impl SleepLink {
    pub fn open(folder: &Path) -> Self {
        let file = folder.join("sleep.sealed");
        let follow = sealed_file::read(&file)
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default();
        Self {
            follow: Mutex::new(follow),
            file,
        }
    }

    /// The state now (none: signed out, and what was followed is
    /// forgotten). A state not in the page's shape is ignored.
    pub fn receive(&self, keeper: &NightKeeper, state: Option<SleepState>, now: i64) {
        let mut follow = self.follow();
        let Some(state) = state else {
            *follow = SleepFollow::default();
            sealed_file::remove(&self.file);
            return;
        };
        if !state.fits() {
            return;
        }
        let before = follow.clone();
        match follow.take(&state, now) {
            Some(SleepAct::Sleep) => keeper.sleep(),
            Some(SleepAct::Wake) => {
                // Early, or the service out of reach: asked again next time.
                follow.woke(!matches!(
                    keeper.wake(),
                    Err(NightError::Refused(Refusal::TooEarly { .. }) | NightError::Unreachable)
                ));
            }
            None => {}
        }
        if *follow != before {
            self.save(&follow);
        }
    }

    fn follow(&self) -> MutexGuard<'_, SleepFollow> {
        self.follow
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn save(&self, follow: &SleepFollow) {
        let bytes = serde_json::to_vec(follow).expect("plain data");
        if let Err(error) = sealed_file::write(&self.file, &bytes) {
            eprintln!("the followed sleep could not be saved: {error}");
        }
    }
}
