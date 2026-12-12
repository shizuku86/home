//! An administrator stopped the service: the stop is recorded, and only
//! once it is kept does the trail say the service ended properly.
//! Otherwise the next start finds a gap, so the stop still leaves a trace.

use chrono::NaiveDateTime;
use home_night::event_log::{Happening, Watched};
use home_night::night_file::NightFile;

use crate::service_trail::ServiceTrail;

pub fn record(night: &NightFile, trail: &ServiceTrail, now: NaiveDateTime) {
    let kept = night
        .events()
        .add([Happening::Watched(Watched::ServiceStopped { at: now })])
        .inspect_err(|error| eprintln!("the stop could not be recorded: {error}"))
        .is_ok();
    if kept {
        trail.end(now);
    }
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;

    fn time(text: &str) -> NaiveDateTime {
        NaiveDateTime::parse_from_str(text, "%Y-%m-%d %H:%M").unwrap()
    }

    #[test]
    fn leaves_a_gap_when_the_stop_cannot_be_kept() {
        let folder = std::env::temp_dir().join(format!("home-stop-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        // The events cannot be written: a folder stands where the file goes.
        fs::create_dir_all(folder.join("events.jsonl")).unwrap();
        let night = NightFile::open(&folder);
        let (trail, _) = ServiceTrail::open(&folder, time("2026-12-13 00:00"));
        record(&night, &trail, time("2026-12-13 01:00"));
        let (_, gap) = ServiceTrail::open(&folder, time("2026-12-13 02:00"));
        assert!(matches!(gap, Some(Watched::ServiceGap { .. })));
        fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn ends_properly_once_the_stop_is_kept() {
        let folder = std::env::temp_dir().join(format!("home-stop-kept-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        let night = NightFile::open(&folder);
        let (trail, _) = ServiceTrail::open(&folder, time("2026-12-13 00:00"));
        record(&night, &trail, time("2026-12-13 01:00"));
        assert_eq!(
            ServiceTrail::open(&folder, time("2026-12-13 02:00")).1,
            None
        );
        assert_eq!(night.events().pending().events.len(), 1);
        fs::remove_dir_all(&folder).unwrap();
    }
}
