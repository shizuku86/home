//! The clock the app rings on its own (docs/clock-design.md 4.2): what the
//! site's window last handed over, kept sealed in the app's folder; which
//! time each alarm, timer and the wake alarm last rang; the changes made here, waiting for
//! the site's window to save them in the vault; and, while the app runs,
//! the snoozes and what is sounding.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use home_restriction::WakeTime;
use serde::{Deserialize, Serialize};

use crate::alarm_rules::last_ring;
use crate::clock;
use crate::clock_snapshot::{AlarmItem, ClockAction, ClockChange, ClockSnapshot, WakeAlarmItem};
use crate::ring::{Ring, RingKind};
use crate::sealed_file;

/// Rung longer than this, it stops by itself; found later, it is missed.
const LONGEST: i64 = 10 * 60_000;

#[derive(Debug, Default, Serialize, Deserialize)]
struct Kept {
    snapshot: Option<ClockSnapshot>,
    pending: Vec<ClockAction>,
    /// The last time each alarm rang (ms).
    rung: HashMap<String, i64>,
    /// The timers rung, as `timer:<id>:<end>`.
    rung_timers: Vec<String>,
    /// The wake time (ms) the wake alarm last rang for.
    #[serde(default)]
    rung_wake: Option<i64>,
    next_action: u64,
}

#[derive(Default)]
struct Inner {
    kept: Kept,
    /// Until when each alarm (or the wake alarm) is snoozed (ms).
    snoozed: HashMap<(RingKind, String), i64>,
    ringing: Vec<Ring>,
}

/// Something to tell with a Windows notification.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Notice {
    pub title: String,
    pub body: String,
}

#[derive(Debug, Default)]
pub struct Tick {
    /// What sounds now, first in line.
    pub first: Option<Ring>,
    pub notices: Vec<Notice>,
}

pub struct ClockKeeper {
    inner: Mutex<Inner>,
    file: PathBuf,
}

impl ClockKeeper {
    /// The clock saved in `folder`, or none yet.
    pub fn open(folder: &Path) -> Self {
        let file = folder.join("clock.sealed");
        let kept = sealed_file::read(&file)
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default();
        Self {
            inner: Mutex::new(Inner {
                kept,
                ..Inner::default()
            }),
            file,
        }
    }

    /// Takes what the site's window handed over (none: signed out, so all
    /// is forgotten) and gives back the changes made here it is to save.
    /// Another user's replaces everything; an older version is not taken.
    pub fn receive(&self, snapshot: Option<ClockSnapshot>, now: i64) -> Vec<ClockAction> {
        let mut inner = self.inner();
        let Some(mut snapshot) = snapshot else {
            *inner = Inner::default();
            sealed_file::remove(&self.file);
            return Vec::new();
        };
        let kept = inner.kept.snapshot.as_ref();
        if !snapshot.fits()
            || kept.is_some_and(|k| k.user == snapshot.user && snapshot.is_older_than(k))
        {
            return inner.kept.pending.clone();
        }
        if kept.is_none_or(|k| k.user != snapshot.user) {
            *inner = Inner::default();
        }
        let Inner { kept, ringing, .. } = &mut *inner;
        for action in &kept.pending {
            snapshot.apply(&action.change);
        }
        // An alarm new here rings from now on, not for a time already past.
        for alarm in &snapshot.alarms {
            kept.rung.entry(alarm.id.clone()).or_insert(now);
        }
        kept.rung
            .retain(|id, _| snapshot.alarms.iter().any(|a| &a.id == id));
        // A timer stopped or changed on another device stops here too, and
        // an alarm deleted or turned off there.
        ringing.retain(|ring| match ring.kind {
            RingKind::Alarm => snapshot.alarms.iter().any(|a| still_rings(a, ring)),
            RingKind::Wake => wake_alarm_on(&snapshot).is_some(),
            RingKind::Timer => snapshot
                .timers
                .iter()
                .any(|t| t.id == ring.id && t.ends_at == Some(ring.due)),
        });
        kept.snapshot = Some(snapshot);
        self.save(kept);
        kept.pending.clone()
    }

    /// The site's window saved these changes in the vault.
    pub fn actions_done(&self, ids: &[String]) {
        let mut inner = self.inner();
        let before = inner.kept.pending.len();
        inner
            .kept
            .pending
            .retain(|action| !ids.contains(&action.id));
        if inner.kept.pending.len() != before {
            self.save(&inner.kept);
        }
    }

    /// Looks for what is due at `now`, with `wake` the wake time of the
    /// sleep on (none: awake, or a nap); a ring unanswered for ten minutes
    /// stops by itself.
    pub fn tick(&self, now: i64, wake: Option<WakeTime>) -> Tick {
        let mut inner = self.inner();
        let Inner {
            kept,
            snoozed,
            ringing,
        } = &mut *inner;
        let Some(snapshot) = kept.snapshot.as_ref() else {
            return Tick::default();
        };
        let mut notices = Vec::new();
        let mut changes = Vec::new();
        let mut changed = false;
        let wall_now = clock::wall(now);

        for alarm in &snapshot.alarms {
            let Some(at) = last_ring(alarm, wall_now, clock::wall(alarm.since)) else {
                continue;
            };
            let at = clock::moment(at);
            if kept.rung.get(&alarm.id).is_some_and(|rung| at <= *rung) {
                continue;
            }
            kept.rung.insert(alarm.id.clone(), at);
            changed = true;
            let ring = Ring {
                key: format!("alarm:{}:{at}", alarm.id),
                kind: RingKind::Alarm,
                id: alarm.id.clone(),
                name: alarm.name.clone(),
                sound: alarm.sound.clone(),
                snooze_minutes: alarm.snooze_minutes,
                once: alarm.days.is_empty(),
                due: at,
                wake_at: None,
                started_at: None,
            };
            if now - at >= LONGEST {
                notices.push(missed(&ring));
            } else {
                notices.push(sounding(&ring));
                enqueue(ringing, ring);
            }
        }

        // The wake alarm sounds only while asleep: おはよう, here or on
        // another device, stops it.
        let waking = wake_alarm_on(snapshot).zip(wake);
        if waking.is_none() {
            ringing.retain(|ring| ring.kind != RingKind::Wake);
            snoozed.retain(|(kind, _), _| *kind != RingKind::Wake);
        }
        if let Some((alarm, wake)) = waking {
            let at = clock::moment(wake.at);
            let due = at - i64::from(alarm.minutes_before) * 60_000;
            // Not for a wake time it already rang for, nor for a time
            // before おやすみ or before it was turned on.
            if now >= due
                && kept.rung_wake != Some(at)
                && due >= clock::moment(wake.asleep_since)
                && due >= alarm.since
            {
                kept.rung_wake = Some(at);
                changed = true;
                let ring = wake_ring(alarm, format!("wake:{at}"), due, at);
                if now - due >= LONGEST {
                    notices.push(missed(&ring));
                } else {
                    notices.push(sounding(&ring));
                    enqueue(ringing, ring);
                }
            }
        }

        let woken: Vec<((RingKind, String), i64)> = snoozed
            .iter()
            .filter(|(_, until)| **until <= now)
            .map(|(snooze, until)| (snooze.clone(), *until))
            .collect();
        for ((kind, id), until) in woken {
            snoozed.remove(&(kind, id.clone()));
            if kind == RingKind::Wake {
                if let Some((alarm, wake)) = waking {
                    let ring = wake_ring(
                        alarm,
                        format!("wake-snooze:{until}"),
                        until,
                        clock::moment(wake.at),
                    );
                    notices.push(sounding(&ring));
                    enqueue(ringing, ring);
                }
                continue;
            }
            if let Some(alarm) = snapshot.alarms.iter().find(|a| a.id == id && may_ring(a)) {
                let ring = Ring {
                    key: format!("snooze:{id}:{until}"),
                    kind: RingKind::Alarm,
                    id,
                    name: alarm.name.clone(),
                    sound: alarm.sound.clone(),
                    snooze_minutes: alarm.snooze_minutes,
                    once: alarm.days.is_empty(),
                    due: until,
                    wake_at: None,
                    started_at: None,
                };
                notices.push(sounding(&ring));
                enqueue(ringing, ring);
            }
        }

        for timer in &snapshot.timers {
            let Some(end) = timer.ends_at.filter(|end| *end <= now) else {
                continue;
            };
            let key = format!("timer:{}:{end}", timer.id);
            if kept.rung_timers.contains(&key) {
                continue;
            }
            kept.rung_timers.push(key.clone());
            changed = true;
            let ring = Ring {
                key,
                kind: RingKind::Timer,
                id: timer.id.clone(),
                name: timer.name.clone(),
                sound: "beep".into(),
                snooze_minutes: 0,
                once: false,
                due: end,
                wake_at: None,
                started_at: None,
            };
            if now - end >= LONGEST {
                notices.push(missed(&ring));
                changes.push(ClockChange::StopTimer {
                    timer: timer.id.clone(),
                });
            } else {
                notices.push(sounding(&ring));
                enqueue(ringing, ring);
            }
        }
        let timers = &snapshot.timers;
        kept.rung_timers.retain(|key| {
            timers.iter().any(|t| {
                t.ends_at
                    .is_some_and(|end| *key == format!("timer:{}:{end}", t.id))
            })
        });

        if ringing
            .first()
            .and_then(|first| first.started_at)
            .is_some_and(|start| now - start >= LONGEST)
        {
            let ring = ringing.remove(0);
            changes.extend(ending(&ring));
        }
        // The next in line begins to sound now.
        if let Some(first) = ringing.first_mut()
            && first.started_at.is_none()
        {
            first.started_at = Some(now);
        }
        for change in changes {
            act(kept, change);
            changed = true;
        }
        if changed {
            self.save(kept);
        }
        Tick {
            first: ringing.first().cloned(),
            notices,
        }
    }

    /// What sounds now, first in line.
    pub fn first(&self) -> Option<Ring> {
        self.inner().ringing.first().cloned()
    }

    /// 止める: a timer goes off every device, and a one-time alarm off.
    pub fn stop(&self, key: &str) {
        let mut inner = self.inner();
        let Inner { kept, ringing, .. } = &mut *inner;
        if let Some(ring) = take(ringing, key)
            && let Some(change) = ending(&ring)
        {
            act(kept, change);
            self.save(kept);
        }
    }

    /// スヌーズ: the alarm (or the wake alarm) rings again after its
    /// snooze, on this PC.
    pub fn snooze(&self, key: &str, now: i64) {
        let mut inner = self.inner();
        let Inner {
            snoozed, ringing, ..
        } = &mut *inner;
        if let Some(ring) = take(ringing, key).filter(|r| r.kind != RingKind::Timer) {
            snoozed.insert(
                (ring.kind, ring.id),
                now + i64::from(ring.snooze_minutes) * 60_000,
            );
        }
    }

    /// 1分延ばす: the timer rings again a minute from now, on every device.
    pub fn extend(&self, key: &str, now: i64) {
        let mut inner = self.inner();
        let Inner { kept, ringing, .. } = &mut *inner;
        if let Some(ring) = take(ringing, key).filter(|r| r.kind == RingKind::Timer) {
            act(
                kept,
                ClockChange::TimerEndsAt {
                    timer: ring.id,
                    ends_at: now + 60_000,
                },
            );
            self.save(kept);
        }
    }

    fn inner(&self) -> MutexGuard<'_, Inner> {
        self.inner
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn save(&self, kept: &Kept) {
        let text = serde_json::to_vec(kept).expect("the clock is plain data");
        if let Err(error) = sealed_file::write(&self.file, &text) {
            eprintln!("the clock could not be saved: {error}");
        }
    }
}

/// Whether `alarm` is still the one `ring` sounds for. A one-time alarm
/// turned off was most likely stopped on another device once it rang, and
/// stopping there does not stop it here (docs/clock-design.md 4.3).
fn still_rings(alarm: &AlarmItem, ring: &Ring) -> bool {
    alarm.id == ring.id && may_ring(alarm)
}

/// The wake alarm, if it is on.
fn wake_alarm_on(snapshot: &ClockSnapshot) -> Option<&WakeAlarmItem> {
    snapshot.wake_alarm.as_ref().filter(|alarm| alarm.on)
}

/// The wake alarm sounding for the wake time `wake_at`, from `due`.
fn wake_ring(alarm: &WakeAlarmItem, key: String, due: i64, wake_at: i64) -> Ring {
    Ring {
        key,
        kind: RingKind::Wake,
        id: String::new(),
        name: String::new(),
        sound: alarm.sound.clone(),
        snooze_minutes: alarm.snooze_minutes,
        once: false,
        due,
        wake_at: Some(wake_at),
        started_at: None,
    }
}

/// On, or a one-time alarm (off once it has rung on some device).
fn may_ring(alarm: &AlarmItem) -> bool {
    alarm.on || alarm.days.is_empty()
}

fn enqueue(ringing: &mut Vec<Ring>, ring: Ring) {
    if !ringing.iter().any(|r| r.key == ring.key) {
        ringing.push(ring);
    }
}

fn take(ringing: &mut Vec<Ring>, key: &str) -> Option<Ring> {
    let at = ringing.iter().position(|ring| ring.key == key)?;
    Some(ringing.remove(at))
}

/// The change that ends `ring` in the vault, if it needs one.
fn ending(ring: &Ring) -> Option<ClockChange> {
    match ring.kind {
        RingKind::Timer => Some(ClockChange::StopTimer {
            timer: ring.id.clone(),
        }),
        RingKind::Alarm if ring.once => Some(ClockChange::AlarmOff {
            alarm: ring.id.clone(),
        }),
        RingKind::Alarm | RingKind::Wake => None,
    }
}

/// Makes a change here now, and keeps it for the site's window to save.
fn act(kept: &mut Kept, change: ClockChange) {
    if let Some(snapshot) = kept.snapshot.as_mut() {
        snapshot.apply(&change);
    }
    kept.next_action += 1;
    kept.pending.push(ClockAction {
        id: kept.next_action.to_string(),
        change,
    });
}

fn what(ring: &Ring) -> &'static str {
    match ring.kind {
        RingKind::Alarm => "アラーム",
        RingKind::Timer => "タイマー",
        RingKind::Wake => "起床アラーム",
    }
}

fn sounding(ring: &Ring) -> Notice {
    Notice {
        title: what(ring).into(),
        body: ring.name.clone(),
    }
}

fn missed(ring: &Ring) -> Notice {
    let at = clock::wall(ring.due).format("%m/%d %H:%M");
    Notice {
        title: format!("鳴らせなかった{}", what(ring)),
        body: format!("{at} {}", ring.name).trim_end().into(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::clock_snapshot::TimerItem;
    use chrono::NaiveDate;
    use std::fs;

    /// 2026-12-14 (a Monday) at the time, here, in ms.
    fn at(h: u32, m: u32, s: u32) -> i64 {
        clock::moment(
            NaiveDate::from_ymd_opt(2026, 12, 14)
                .unwrap()
                .and_hms_opt(h, m, s)
                .unwrap(),
        )
    }

    fn folder(name: &str) -> PathBuf {
        let folder = std::env::temp_dir().join(format!("home-clock-{name}-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        folder
    }

    fn alarm(days: Vec<u8>, date: Option<&str>) -> AlarmItem {
        AlarmItem {
            id: "a".into(),
            time: "07:00".into(),
            days,
            date: date.map(Into::into),
            name: "朝".into(),
            sound: "bell".into(),
            snooze_minutes: 5,
            on: true,
            since: at(6, 0, 0),
        }
    }

    fn snapshot(
        user: &str,
        version: &str,
        alarms: Vec<AlarmItem>,
        timers: Vec<TimerItem>,
    ) -> ClockSnapshot {
        ClockSnapshot {
            user: user.into(),
            version: version.into(),
            alarms,
            timers,
            wake_alarm: None,
        }
    }

    fn timer(ends_at: i64) -> TimerItem {
        TimerItem {
            id: "t".into(),
            name: "お茶".into(),
            ends_at: Some(ends_at),
        }
    }

    #[test]
    fn rings_an_alarm_once_and_again_after_a_snooze() {
        let keeper = ClockKeeper::open(&folder("alarm"));
        keeper.receive(
            Some(snapshot("u", "1", vec![alarm(vec![1], None)], vec![])),
            at(6, 59, 0),
        );
        assert!(keeper.tick(at(6, 59, 59), None).first.is_none());
        let tick = keeper.tick(at(7, 0, 1), None);
        let ring = tick.first.unwrap();
        assert_eq!(ring.name, "朝");
        assert_eq!(
            tick.notices,
            vec![Notice {
                title: "アラーム".into(),
                body: "朝".into()
            }]
        );
        // Found once only.
        assert!(keeper.tick(at(7, 0, 2), None).notices.is_empty());
        keeper.snooze(&ring.key, at(7, 0, 3));
        assert!(keeper.tick(at(7, 1, 0), None).first.is_none());
        let again = keeper.tick(at(7, 5, 3), None).first.unwrap();
        keeper.stop(&again.key);
        assert!(keeper.first().is_none());
        // A repeating alarm needs nothing saved in the vault.
        assert!(
            keeper
                .receive(
                    Some(snapshot("u", "1", vec![alarm(vec![1], None)], vec![])),
                    at(7, 6, 0)
                )
                .is_empty()
        );
    }

    #[test]
    fn a_new_alarm_does_not_ring_for_a_time_already_past() {
        let keeper = ClockKeeper::open(&folder("new"));
        keeper.receive(
            Some(snapshot("u", "1", vec![alarm(vec![1], None)], vec![])),
            at(7, 3, 0),
        );
        assert!(keeper.tick(at(7, 3, 1), None).first.is_none());
    }

    #[test]
    fn a_stopped_timer_waits_for_the_site_to_save_it() {
        let folder = folder("timer");
        let keeper = ClockKeeper::open(&folder);
        let sent = snapshot("u", "1", vec![], vec![timer(at(7, 0, 0))]);
        keeper.receive(Some(sent.clone()), at(6, 0, 0));
        let ring = keeper.tick(at(7, 0, 0), None).first.unwrap();
        keeper.stop(&ring.key);
        // Sent again before the vault has it: still stopped here.
        let actions = keeper.receive(Some(sent.clone()), at(7, 0, 1));
        assert_eq!(
            actions.iter().map(|a| a.change.clone()).collect::<Vec<_>>(),
            vec![ClockChange::StopTimer { timer: "t".into() }]
        );
        assert!(keeper.tick(at(7, 0, 2), None).first.is_none());
        // Kept across a restart until the site saves it.
        let reopened = ClockKeeper::open(&folder);
        assert_eq!(reopened.receive(Some(sent), at(7, 0, 3)).len(), 1);
        reopened.actions_done(&[actions[0].id.clone()]);
        assert!(
            reopened
                .receive(Some(snapshot("u", "2", vec![], vec![])), at(7, 0, 4))
                .is_empty()
        );
        fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn extends_a_timer_by_a_minute_from_now() {
        let keeper = ClockKeeper::open(&folder("extend"));
        keeper.receive(
            Some(snapshot("u", "1", vec![], vec![timer(at(7, 0, 0))])),
            at(6, 0, 0),
        );
        let ring = keeper.tick(at(7, 0, 5), None).first.unwrap();
        keeper.extend(&ring.key, at(7, 0, 10));
        assert!(keeper.tick(at(7, 1, 9), None).first.is_none());
        assert!(keeper.tick(at(7, 1, 10), None).first.is_some());
    }

    #[test]
    fn stops_by_itself_ten_minutes_after_it_begins_to_sound() {
        let keeper = ClockKeeper::open(&folder("long"));
        let once = alarm(vec![], Some("2026-12-14"));
        keeper.receive(
            Some(snapshot("u", "1", vec![once], vec![timer(at(7, 5, 0))])),
            at(6, 0, 0),
        );
        keeper.tick(at(7, 0, 0), None);
        let waiting = keeper.tick(at(7, 5, 0), None);
        assert_eq!(waiting.first.unwrap().kind, RingKind::Alarm);
        // The timer behind it starts its ten minutes only when first.
        assert_eq!(
            keeper.tick(at(7, 10, 0), None).first.unwrap().kind,
            RingKind::Timer
        );
        assert_eq!(
            keeper.tick(at(7, 19, 59), None).first.unwrap().kind,
            RingKind::Timer
        );
        assert!(keeper.tick(at(7, 20, 0), None).first.is_none());
        let actions = keeper.receive(Some(snapshot("u", "1", vec![], vec![])), at(7, 21, 0));
        assert_eq!(
            actions.iter().map(|a| a.change.clone()).collect::<Vec<_>>(),
            vec![
                ClockChange::AlarmOff { alarm: "a".into() },
                ClockChange::StopTimer { timer: "t".into() },
            ]
        );
    }

    #[test]
    fn tells_what_was_found_too_late_instead_of_ringing() {
        let keeper = ClockKeeper::open(&folder("late"));
        keeper.receive(
            Some(snapshot("u", "1", vec![], vec![timer(at(7, 0, 0))])),
            at(6, 0, 0),
        );
        let tick = keeper.tick(at(7, 10, 0), None);
        assert!(tick.first.is_none());
        assert_eq!(tick.notices[0].title, "鳴らせなかったタイマー");
        assert_eq!(
            keeper
                .receive(
                    Some(snapshot("u", "1", vec![], vec![timer(at(7, 0, 0))])),
                    at(7, 11, 0)
                )
                .len(),
            1
        );
    }

    #[test]
    fn takes_no_older_version_and_forgets_on_sign_out_or_another_user() {
        let folder = folder("users");
        let keeper = ClockKeeper::open(&folder);
        keeper.receive(
            Some(snapshot("u", "5", vec![], vec![timer(at(7, 0, 0))])),
            at(6, 0, 0),
        );
        keeper.receive(Some(snapshot("u", "4", vec![], vec![])), at(6, 0, 1));
        assert!(keeper.tick(at(7, 0, 0), None).first.is_some());
        // Another user: nothing of the first user's stays or sounds.
        keeper.receive(Some(snapshot("v", "1", vec![], vec![])), at(7, 0, 1));
        assert!(keeper.first().is_none());
        keeper.receive(None, at(7, 0, 2));
        assert!(!folder.join("clock.sealed").exists());
        assert!(
            ClockKeeper::open(&folder)
                .tick(at(8, 0, 0), None)
                .first
                .is_none()
        );
        fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn an_alarm_deleted_or_turned_off_elsewhere_stops_sounding_here() {
        let keeper = ClockKeeper::open(&folder("deleted"));
        let daily = alarm(vec![1], None);
        keeper.receive(
            Some(snapshot("u", "1", vec![daily.clone()], vec![])),
            at(6, 0, 0),
        );
        assert!(keeper.tick(at(7, 0, 0), None).first.is_some());
        let off = AlarmItem {
            on: false,
            ..daily.clone()
        };
        keeper.receive(Some(snapshot("u", "2", vec![off], vec![])), at(7, 0, 5));
        assert!(keeper.first().is_none());

        let keeper = ClockKeeper::open(&folder("deleted-once"));
        let once = alarm(vec![], Some("2026-12-14"));
        keeper.receive(
            Some(snapshot("u", "1", vec![once.clone()], vec![])),
            at(6, 0, 0),
        );
        assert!(keeper.tick(at(7, 0, 0), None).first.is_some());
        // Stopped on another device (so off there): it rings on here.
        let stopped = AlarmItem { on: false, ..once };
        keeper.receive(Some(snapshot("u", "2", vec![stopped], vec![])), at(7, 0, 5));
        assert!(keeper.first().is_some());
        keeper.receive(Some(snapshot("u", "3", vec![], vec![])), at(7, 0, 6));
        assert!(keeper.first().is_none());

        // What it is now decides, not what it was when it began to ring.
        let keeper = ClockKeeper::open(&folder("changed-kind"));
        keeper.receive(
            Some(snapshot("u", "1", vec![daily.clone()], vec![])),
            at(6, 0, 0),
        );
        assert!(keeper.tick(at(7, 0, 0), None).first.is_some());
        let now_once = AlarmItem {
            on: false,
            days: vec![],
            date: Some("2026-12-15".into()),
            ..daily.clone()
        };
        keeper.receive(
            Some(snapshot("u", "2", vec![now_once], vec![])),
            at(7, 0, 5),
        );
        assert!(keeper.first().is_some());
        let keeper = ClockKeeper::open(&folder("changed-kind-back"));
        let once = alarm(vec![], Some("2026-12-14"));
        keeper.receive(Some(snapshot("u", "1", vec![once], vec![])), at(6, 0, 0));
        assert!(keeper.tick(at(7, 0, 0), None).first.is_some());
        let now_daily = AlarmItem { on: false, ..daily };
        keeper.receive(
            Some(snapshot("u", "2", vec![now_daily], vec![])),
            at(7, 0, 5),
        );
        assert!(keeper.first().is_none());
    }

    #[test]
    fn a_snooze_rings_again_only_if_the_alarm_may_still_ring() {
        let daily = alarm(vec![1], None);
        let snoozed = |name: &str, now_is: AlarmItem| {
            let keeper = ClockKeeper::open(&folder(name));
            keeper.receive(
                Some(snapshot("u", "1", vec![daily.clone()], vec![])),
                at(6, 0, 0),
            );
            let ring = keeper.tick(at(7, 0, 0), None).first.unwrap();
            keeper.snooze(&ring.key, at(7, 0, 1));
            keeper.receive(Some(snapshot("u", "2", vec![now_is], vec![])), at(7, 1, 0));
            keeper.tick(at(7, 5, 1), None).first.is_some()
        };
        // Made one-time (off as one stopped elsewhere): rings again.
        let once = AlarmItem {
            on: false,
            days: vec![],
            date: Some("2026-12-15".into()),
            ..daily.clone()
        };
        assert!(snoozed("snooze-once", once));
        // Still repeating, but turned off: does not.
        let off = AlarmItem {
            on: false,
            ..daily.clone()
        };
        assert!(!snoozed("snooze-off", off));
    }

    #[test]
    fn a_timer_stopped_elsewhere_stops_sounding_here() {
        let keeper = ClockKeeper::open(&folder("elsewhere"));
        keeper.receive(
            Some(snapshot("u", "1", vec![], vec![timer(at(7, 0, 0))])),
            at(6, 0, 0),
        );
        assert!(keeper.tick(at(7, 0, 0), None).first.is_some());
        keeper.receive(Some(snapshot("u", "2", vec![], vec![])), at(7, 0, 5));
        assert!(keeper.first().is_none());
    }

    /// Asleep since 23:00 the night before, おはよう from 07:00.
    fn night() -> Option<WakeTime> {
        Some(WakeTime {
            asleep_since: clock::wall(at(0, 0, 0)) - chrono::Duration::hours(1),
            at: clock::wall(at(7, 0, 0)),
        })
    }

    /// The wake alarm, ten minutes before the wake time, on since 06:00.
    fn with_wake(on: bool) -> ClockSnapshot {
        ClockSnapshot {
            wake_alarm: Some(WakeAlarmItem {
                on,
                minutes_before: 10,
                sound: "bell".into(),
                snooze_minutes: 5,
                since: at(0, 0, 0) - 7_200_000,
            }),
            ..snapshot("u", "1", vec![], vec![])
        }
    }

    #[test]
    fn rings_the_wake_alarm_before_the_wake_time_until_おはよう() {
        let keeper = ClockKeeper::open(&folder("wake"));
        keeper.receive(Some(with_wake(true)), at(6, 0, 0));
        assert!(keeper.tick(at(6, 49, 59), night()).first.is_none());
        let tick = keeper.tick(at(6, 50, 0), night());
        let ring = tick.first.unwrap();
        assert_eq!(ring.kind, RingKind::Wake);
        assert_eq!(ring.wake_at, Some(at(7, 0, 0)));
        assert_eq!(tick.notices[0].title, "起床アラーム");
        // Stopped, it does not ring again for the same wake time.
        keeper.stop(&ring.key);
        assert!(keeper.tick(at(6, 51, 0), night()).first.is_none());

        let keeper = ClockKeeper::open(&folder("wake-snooze"));
        keeper.receive(Some(with_wake(true)), at(6, 0, 0));
        let ring = keeper.tick(at(6, 50, 0), night()).first.unwrap();
        keeper.snooze(&ring.key, at(6, 50, 1));
        let again = keeper.tick(at(6, 55, 1), night()).first.unwrap();
        assert_eq!(again.kind, RingKind::Wake);
        assert_eq!(again.wake_at, Some(at(7, 0, 0)));
        // おはよう (here or elsewhere) stops it, and a snooze with it.
        keeper.snooze(&again.key, at(6, 55, 2));
        assert!(keeper.tick(at(6, 56, 0), None).first.is_none());
        assert!(keeper.tick(at(7, 0, 2), night()).first.is_none());
    }

    #[test]
    fn the_wake_alarm_rings_only_for_a_sleep_it_may() {
        // A nap, or awake: no wake time.
        let keeper = ClockKeeper::open(&folder("wake-nap"));
        keeper.receive(Some(with_wake(true)), at(6, 0, 0));
        assert!(keeper.tick(at(6, 50, 0), None).first.is_none());
        // Off.
        let keeper = ClockKeeper::open(&folder("wake-off"));
        keeper.receive(Some(with_wake(false)), at(6, 0, 0));
        assert!(keeper.tick(at(6, 50, 0), night()).first.is_none());
        // おやすみ after its time: not at once.
        let keeper = ClockKeeper::open(&folder("wake-late"));
        keeper.receive(Some(with_wake(true)), at(6, 0, 0));
        let late = Some(WakeTime {
            asleep_since: clock::wall(at(6, 55, 0)),
            at: clock::wall(at(7, 0, 0)),
        });
        assert!(keeper.tick(at(6, 55, 1), late).first.is_none());
        // Found ten minutes late (the PC was off): told, not rung.
        let keeper = ClockKeeper::open(&folder("wake-missed"));
        keeper.receive(Some(with_wake(true)), at(6, 0, 0));
        let tick = keeper.tick(at(7, 0, 0), night());
        assert!(tick.first.is_none());
        assert_eq!(tick.notices[0].title, "鳴らせなかった起床アラーム");
    }

    #[test]
    fn the_wake_alarm_turned_off_elsewhere_stops_sounding_here() {
        let keeper = ClockKeeper::open(&folder("wake-elsewhere"));
        keeper.receive(Some(with_wake(true)), at(6, 0, 0));
        assert!(keeper.tick(at(6, 50, 0), night()).first.is_some());
        keeper.receive(
            Some(ClockSnapshot {
                version: "2".into(),
                ..with_wake(false)
            }),
            at(6, 50, 5),
        );
        assert!(keeper.first().is_none());
    }
}
