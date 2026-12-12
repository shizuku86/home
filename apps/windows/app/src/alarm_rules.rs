//! When an alarm rings, on the PC's wall clock: the same rules as the web
//! (apps/web/src/lib/clock/alarm.ts), passing the same cases
//! (apps/shared/clock-alarm-cases.json).

use chrono::{Datelike, Duration, NaiveDate, NaiveDateTime, NaiveTime};

use crate::clock_snapshot::AlarmItem;

/// `time` (`07:30`) on `day`.
fn at(day: NaiveDate, time: &str) -> Option<NaiveDateTime> {
    NaiveTime::parse_from_str(time, "%H:%M")
        .ok()
        .map(|time| day.and_time(time))
}

/// The last time it was to ring, at or before `now` and not before
/// `since` (when it was made or changed). A one-time alarm: its own date,
/// however long ago; a repeating one: in the last two days.
pub fn last_ring(
    alarm: &AlarmItem,
    now: NaiveDateTime,
    since: NaiveDateTime,
) -> Option<NaiveDateTime> {
    if !alarm.on {
        return None;
    }
    if alarm.days.is_empty() {
        let day = NaiveDate::parse_from_str(alarm.date.as_deref()?, "%Y-%m-%d").ok()?;
        let ring = at(day, &alarm.time)?;
        return (ring <= now && ring >= since).then_some(ring);
    }
    let from = since.max(now - Duration::days(2));
    let mut day = now.date();
    while day >= from.date() {
        let weekday = u8::try_from(day.weekday().num_days_from_sunday()).unwrap_or(0);
        if alarm.days.contains(&weekday)
            && let Some(ring) = at(day, &alarm.time)
            && ring <= now
            && ring >= from
        {
            return Some(ring);
        }
        day = day.pred_opt()?;
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde::Deserialize;

    #[derive(Deserialize)]
    struct Table {
        cases: Vec<Case>,
    }

    #[derive(Deserialize)]
    struct Case {
        name: String,
        alarm: CaseAlarm,
        now: String,
        last: Option<String>,
    }

    #[derive(Deserialize)]
    struct CaseAlarm {
        time: String,
        #[serde(default)]
        days: Vec<u8>,
        date: Option<String>,
        since: Option<String>,
        on: Option<bool>,
    }

    fn wall(text: &str) -> NaiveDateTime {
        NaiveDateTime::parse_from_str(text, "%Y-%m-%dT%H:%M").unwrap()
    }

    #[test]
    fn passes_the_cases_the_web_passes() {
        let table: Table =
            serde_json::from_str(include_str!("../../../shared/clock-alarm-cases.json")).unwrap();
        assert!(!table.cases.is_empty());
        for case in table.cases {
            let alarm = AlarmItem {
                id: "a".into(),
                time: case.alarm.time,
                days: case.alarm.days,
                date: case.alarm.date,
                name: String::new(),
                sound: "bell".into(),
                snooze_minutes: 5,
                on: case.alarm.on.unwrap_or(true),
                since: 0,
            };
            let since = case.alarm.since.as_deref().map_or(NaiveDateTime::MIN, wall);
            assert_eq!(
                last_ring(&alarm, wall(&case.now), since),
                case.last.as_deref().map(wall),
                "{}",
                case.name
            );
        }
    }
}
