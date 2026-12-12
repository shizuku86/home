//! The service's own trail (`alive.json`): when it was last seen running,
//! and whether it then ended by a stop or a shutdown. Found at the next
//! start without such an end, the time between is a gap: the service was
//! ended by force, crashed, or the power went (docs/windows-app-design.md
//! 7). Kept in the service's folder, which only SYSTEM and administrators
//! may change.

use std::fs;
use std::path::{Path, PathBuf};

use chrono::NaiveDateTime;
use home_night::event_log::Watched;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
struct Trail {
    last: NaiveDateTime,
    ended: bool,
}

pub struct ServiceTrail {
    file: PathBuf,
}

impl ServiceTrail {
    /// The trail in `folder`, and the gap it shows, if the last run did not
    /// end properly.
    pub fn open(folder: &Path, now: NaiveDateTime) -> (Self, Option<Watched>) {
        let file = folder.join("alive.json");
        let last: Option<Trail> = fs::read(&file)
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok());
        let gap = last
            .filter(|trail| !trail.ended)
            .map(|trail| Watched::ServiceGap {
                from: trail.last,
                to: now,
            });
        let trail = Self { file };
        trail.write(Trail {
            last: now,
            ended: false,
        });
        (trail, gap)
    }

    /// Still running at `now`.
    pub fn beat(&self, now: NaiveDateTime) {
        self.write(Trail {
            last: now,
            ended: false,
        });
    }

    /// Ending properly at `now` (a stop or a shutdown).
    pub fn end(&self, now: NaiveDateTime) {
        self.write(Trail {
            last: now,
            ended: true,
        });
    }

    fn write(&self, trail: Trail) {
        let next = self.file.with_extension("json.next");
        let text = serde_json::to_vec(&trail).expect("plain data");
        let _ = fs::write(&next, text).and_then(|()| fs::rename(&next, &self.file));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn time(text: &str) -> NaiveDateTime {
        NaiveDateTime::parse_from_str(text, "%Y-%m-%d %H:%M").unwrap()
    }

    #[test]
    fn finds_a_gap_only_after_an_improper_end() {
        let folder = std::env::temp_dir().join(format!("home-trail-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        let (trail, gap) = ServiceTrail::open(&folder, time("2026-12-12 22:00"));
        assert_eq!(gap, None);
        trail.beat(time("2026-12-12 23:00"));
        // Ended by force: the next start finds the gap.
        let (trail, gap) = ServiceTrail::open(&folder, time("2026-12-13 01:00"));
        assert_eq!(
            gap,
            Some(Watched::ServiceGap {
                from: time("2026-12-12 23:00"),
                to: time("2026-12-13 01:00"),
            })
        );
        trail.end(time("2026-12-13 02:00"));
        assert_eq!(
            ServiceTrail::open(&folder, time("2026-12-13 07:00")).1,
            None
        );
        fs::remove_dir_all(&folder).unwrap();
    }
}
