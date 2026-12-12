//! The events to record (docs/windows-app-design.md 7), kept in the folder
//! until the site's window has written them to the sleep records: each
//! with an id, so writing one again makes no second record. `seen.json`
//! holds the ids the server was last found to have; the others are handed
//! over again and again.

use std::collections::HashSet;
use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard};
use std::time::{SystemTime, UNIX_EPOCH};

use chrono::NaiveDateTime;
use home_restriction::Event;
use serde::{Deserialize, Serialize};

/// The most events handed over at once (each fits in about 2 KB).
pub const MOST_HANDED: usize = 20;
/// The most ids taken as seen at once.
pub const MOST_SEEN: usize = 1000;

/// What the service found, beside what the rules did.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Watched {
    /// The app ended while the night was on, and was started again.
    AppEnded { at: NaiveDateTime },
    /// An administrator stopped the service.
    ServiceStopped { at: NaiveDateTime },
    /// The service was not running from `from` to `to`, and did not end
    /// by a stop or a shutdown (ended by force, a crash, or the power).
    ServiceGap {
        from: NaiveDateTime,
        to: NaiveDateTime,
    },
    /// The PC's clock was set from `from` to `to`.
    ClockChanged {
        from: NaiveDateTime,
        to: NaiveDateTime,
    },
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Happening {
    Rule(Event),
    Watched(Watched),
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Recorded {
    pub id: String,
    pub event: Happening,
}

pub struct EventLog {
    file: PathBuf,
    seen_file: PathBuf,
    lock: Mutex<()>,
}

static COUNT: AtomicU64 = AtomicU64::new(0);

impl EventLog {
    pub fn open(folder: &Path) -> Self {
        Self {
            file: folder.join("events.jsonl"),
            seen_file: folder.join("seen.json"),
            lock: Mutex::new(()),
        }
    }

    /// Adds the events; an error says they may not all be kept.
    pub fn add(&self, events: impl IntoIterator<Item = Happening>) -> io::Result<()> {
        let mut lines = String::new();
        for event in events {
            let recorded = Recorded {
                id: new_id(),
                event,
            };
            lines += &serde_json::to_string(&recorded).expect("events are plain data");
            lines.push('\n');
        }
        if lines.is_empty() {
            return Ok(());
        }
        let _held = self.lock();
        let mut log = OpenOptions::new()
            .create(true)
            .append(true)
            .open(&self.file)?;
        log.write_all(lines.as_bytes())?;
        log.sync_data()
    }

    /// Events the server was not found to have, oldest first.
    pub fn pending(&self) -> Vec<Recorded> {
        let _held = self.lock();
        let seen = self.seen();
        self.all()
            .into_iter()
            .filter(|recorded| !seen.contains(&recorded.id))
            .take(MOST_HANDED)
            .collect()
    }

    /// The server has these, and no others: the list replaces the last
    /// one, so an event missing from it is handed over again even if an
    /// earlier list had it (more than `MOST_SEEN` ids: none taken).
    pub fn seen_on_server(&self, ids: &[String]) {
        if ids.len() > MOST_SEEN {
            return;
        }
        let _held = self.lock();
        let known: HashSet<String> = self.all().into_iter().map(|r| r.id).collect();
        let seen: HashSet<&String> = ids.iter().filter(|id| known.contains(*id)).collect();
        let mut list: Vec<&String> = seen.into_iter().collect();
        list.sort();
        let next = self.seen_file.with_extension("json.next");
        let text = serde_json::to_vec(&list).expect("plain data");
        let _ = fs::write(&next, text).and_then(|()| fs::rename(&next, &self.seen_file));
    }

    fn all(&self) -> Vec<Recorded> {
        fs::read_to_string(&self.file)
            .unwrap_or_default()
            .lines()
            .filter_map(|line| serde_json::from_str(line).ok())
            .collect()
    }

    fn seen(&self) -> HashSet<String> {
        fs::read(&self.seen_file)
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default()
    }

    fn lock(&self) -> MutexGuard<'_, ()> {
        self.lock
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

/// Unique on this PC: the time, the process and a count.
fn new_id() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |time| time.as_nanos());
    let count = COUNT.fetch_add(1, Ordering::Relaxed);
    format!("pc-{nanos:x}-{:x}-{count:x}", std::process::id())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn time(text: &str) -> NaiveDateTime {
        NaiveDateTime::parse_from_str(text, "%Y-%m-%d %H:%M").unwrap()
    }

    #[test]
    fn hands_over_what_the_server_does_not_have_yet() {
        let folder = std::env::temp_dir().join(format!("home-events-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        let log = EventLog::open(&folder);
        log.add([
            Happening::Rule(Event::Woke {
                at: time("2026-12-13 07:00"),
            }),
            Happening::Watched(Watched::ServiceStopped {
                at: time("2026-12-13 01:00"),
            }),
        ])
        .unwrap();
        let pending = log.pending();
        assert_eq!(pending.len(), 2);
        assert_ne!(pending[0].id, pending[1].id);
        assert!(matches!(pending[1].event, Happening::Watched(_)));
        // Ids the log does not know are not kept.
        log.seen_on_server(&[pending[0].id.clone(), "other".into()]);
        assert_eq!(log.pending(), vec![pending[1].clone()]);
        assert!(
            !fs::read_to_string(folder.join("seen.json"))
                .unwrap()
                .contains("other")
        );
        // A later list without it: handed over again.
        log.seen_on_server(&[pending[1].id.clone()]);
        assert_eq!(log.pending(), vec![pending[0].clone()]);
        fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn says_when_events_could_not_be_kept() {
        // A folder that is not there: nothing can be written.
        let log = EventLog::open(&std::env::temp_dir().join("home-events-missing").join("x"));
        let stopped = Happening::Watched(Watched::ServiceStopped {
            at: time("2026-12-13 01:00"),
        });
        assert!(log.add([stopped]).is_err());
        assert!(log.add([]).is_ok());
    }

    #[test]
    fn writes_the_shape_the_page_reads() {
        let recorded = Recorded {
            id: "pc-1".into(),
            event: Happening::Watched(Watched::ClockChanged {
                from: time("2026-12-13 01:00"),
                to: time("2026-12-12 20:00"),
            }),
        };
        assert_eq!(
            serde_json::to_string(&recorded).unwrap(),
            r#"{"id":"pc-1","event":{"kind":"clockChanged","from":"2026-12-13T01:00:00","to":"2026-12-12T20:00:00"}}"#
        );
    }
}
