//! The events to record (docs/windows-app-design.md 7), kept in the folder
//! until the site's window has written them to the sleep records: each
//! with an id (a UUID, as the server takes), so writing one again makes no
//! second record. `seen.json` holds the ids the server was found to have;
//! the others are handed over again and again. The newest `CHECKED` events
//! are checked anew at every look, so a wrong list is put right by the
//! next one.

use std::collections::HashSet;
use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use chrono::NaiveDateTime;
use home_restriction::Event;
use serde::{Deserialize, Serialize};

/// The most events handed over at once (each fits in about 2 KB: with
/// the checked ids, one answer stays well inside one line of the pipe).
pub const MOST_HANDED: usize = 10;
/// The newest events checked at every look (their ids fit in one line of
/// the pipe: about 20 KB).
pub const CHECKED: usize = 500;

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

/// What the site's window is handed at a look.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Pending {
    /// The events the server was not found to have, oldest first.
    pub events: Vec<Recorded>,
    /// The ids of the newest events: the window says which of them the
    /// server has.
    pub checked: Vec<String>,
}

impl EventLog {
    pub fn open(folder: &Path) -> Self {
        let log = Self {
            file: folder.join("events.jsonl"),
            seen_file: folder.join("seen.json"),
            lock: Mutex::new(()),
        };
        log.give_uuids();
        log
    }

    /// Events kept before the ids were UUIDs (the server takes no other)
    /// get one, once: the file is written anew and put in place whole.
    fn give_uuids(&self) {
        let _held = self.lock();
        let Ok(text) = fs::read_to_string(&self.file) else {
            return;
        };
        let mut changed = false;
        let mut lines = String::new();
        for line in text.lines() {
            match serde_json::from_str::<Recorded>(line) {
                Ok(mut recorded) if uuid::Uuid::parse_str(&recorded.id).is_err() => {
                    recorded.id = new_id();
                    changed = true;
                    lines += &serde_json::to_string(&recorded).expect("events are plain data");
                }
                _ => lines += line,
            }
            lines.push('\n');
        }
        if changed {
            let next = self.file.with_extension("jsonl.next");
            let _ = fs::write(&next, lines).and_then(|()| fs::rename(&next, &self.file));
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

    /// What to write, and what to check.
    pub fn pending(&self) -> Pending {
        let _held = self.lock();
        let seen = self.seen();
        let all = self.all();
        Pending {
            events: all
                .iter()
                .filter(|recorded| !seen.contains(&recorded.id))
                .take(MOST_HANDED)
                .cloned()
                .collect(),
            checked: newest(&all).map(|recorded| recorded.id.clone()).collect(),
        }
    }

    /// The server has `held`; of `checked` (the ids handed over to be
    /// checked), it has those in `held` and no others. What was found of
    /// `checked` before is replaced, so an event missing now is handed over
    /// again even if an earlier list had it; other events written (older
    /// than those checked) are added. Too many ids: none taken.
    pub fn seen_on_server(&self, checked: &[String], held: &[String]) {
        if checked.len() > CHECKED || held.len() > CHECKED + MOST_HANDED {
            return;
        }
        let _held = self.lock();
        let all = self.all();
        let known: HashSet<&String> = all.iter().map(|recorded| &recorded.id).collect();
        let mut seen = self.seen();
        seen.retain(|id| known.contains(id) && !checked.contains(id));
        seen.extend(held.iter().filter(|id| known.contains(id)).cloned());
        let mut list: Vec<&String> = seen.iter().collect();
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

/// The newest `CHECKED` of `all`.
fn newest(all: &[Recorded]) -> impl Iterator<Item = &Recorded> {
    all.iter().skip(all.len().saturating_sub(CHECKED))
}

fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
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
        let pending = log.pending().events;
        assert_eq!(pending.len(), 2);
        assert!(uuid::Uuid::parse_str(&pending[0].id).is_ok());
        assert_ne!(pending[0].id, pending[1].id);
        assert!(matches!(pending[1].event, Happening::Watched(_)));
        // Ids the log does not know are not kept.
        let checked = log.pending().checked;
        log.seen_on_server(&checked, &[pending[0].id.clone(), "other".into()]);
        assert_eq!(log.pending().events, vec![pending[1].clone()]);
        assert!(
            !fs::read_to_string(folder.join("seen.json"))
                .unwrap()
                .contains("other")
        );
        // A later list without it: handed over again.
        log.seen_on_server(&checked, &[pending[1].id.clone()]);
        assert_eq!(log.pending().events, vec![pending[0].clone()]);
        fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn keeps_what_was_found_of_events_older_than_those_checked() {
        let folder = std::env::temp_dir().join(format!("home-events-old-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        let log = EventLog::open(&folder);
        let woke = |minute: usize| {
            Happening::Rule(Event::Woke {
                at: time("2026-12-13 07:00") + chrono::TimeDelta::minutes(minute as i64),
            })
        };
        log.add((0..CHECKED + 1).map(woke)).unwrap();
        let first = log.pending();
        assert_eq!(first.checked.len(), CHECKED);
        let all: Vec<String> = log.all().into_iter().map(|r| r.id).collect();
        // The oldest is not checked any more: marked once, it stays.
        assert!(!first.checked.contains(&all[0]));
        fs::write(
            folder.join("seen.json"),
            serde_json::to_vec(&[&all[0]]).unwrap(),
        )
        .unwrap();
        log.seen_on_server(&first.checked, &first.checked);
        assert!(log.pending().events.is_empty());
        // Too many ids: none taken.
        log.seen_on_server(&vec![String::new(); CHECKED + 1], &[]);
        assert!(log.pending().events.is_empty());
        fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn marks_older_events_written_beyond_those_checked() {
        let folder = std::env::temp_dir().join(format!("home-events-back-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        let log = EventLog::open(&folder);
        let woke = |minute: usize| {
            Happening::Rule(Event::Woke {
                at: time("2026-12-13 07:00") + chrono::TimeDelta::minutes(minute as i64),
            })
        };
        log.add((0..CHECKED + 15).map(woke)).unwrap();
        let first = log.pending();
        // The oldest ten are handed over, but are not among those checked.
        assert!(!first.checked.contains(&first.events[0].id));
        // Events added between the look and the answer.
        log.add((0..3).map(woke)).unwrap();
        let written: Vec<String> = first.events.iter().map(|r| r.id.clone()).collect();
        log.seen_on_server(&first.checked, &[written, first.checked.clone()].concat());
        let next = log.pending();
        // The other five old ones, and the three added.
        assert_eq!(next.events.len(), 8);
        assert!(next.events.iter().all(|r| !first.checked.contains(&r.id)));
        fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn gives_uuids_to_events_kept_before() {
        let folder = std::env::temp_dir().join(format!("home-events-uuid-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        fs::write(
            folder.join("events.jsonl"),
            "{\"id\":\"pc-1\",\"event\":{\"kind\":\"woke\",\"at\":\"2026-12-13T07:00:00\"}}\n",
        )
        .unwrap();
        let id = EventLog::open(&folder).pending().events[0].id.clone();
        assert!(uuid::Uuid::parse_str(&id).is_ok());
        // Opened again: the same id.
        assert_eq!(EventLog::open(&folder).pending().events[0].id, id);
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
            id: "e1".into(),
            event: Happening::Watched(Watched::ClockChanged {
                from: time("2026-12-13 01:00"),
                to: time("2026-12-12 20:00"),
            }),
        };
        assert_eq!(
            serde_json::to_string(&recorded).unwrap(),
            r#"{"id":"e1","event":{"kind":"clockChanged","from":"2026-12-13T01:00:00","to":"2026-12-12T20:00:00"}}"#
        );
    }
}
