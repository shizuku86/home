//! Notices the PC's clock being set: when Windows says the time changed,
//! the clock is compared with what it should say, the time it said last
//! and the milliseconds counted since (which go on in sleep). A change of
//! more than 2 minutes is one to record; smaller ones are the clock being
//! kept right.

use chrono::{DateTime, Local, TimeDelta, Utc};
use home_night::event_log::Watched;
use windows::Win32::System::SystemInformation::GetTickCount64;

/// Smaller changes are not recorded.
const SMALLEST: TimeDelta = TimeDelta::minutes(2);

pub struct ClockWatch {
    clock: DateTime<Utc>,
    tick: u64,
}

impl ClockWatch {
    pub fn new() -> Self {
        Self {
            clock: Utc::now(),
            tick: tick(),
        }
    }

    /// Takes the clock as it is now as right.
    pub fn rebase(&mut self) {
        *self = Self::new();
    }

    /// After Windows said the time changed: the change, if large.
    pub fn changed(&mut self) -> Option<Watched> {
        let (clock, tick) = (Utc::now(), tick());
        let change = change(self.clock, self.tick, clock, tick);
        self.clock = clock;
        self.tick = tick;
        change
    }
}

fn tick() -> u64 {
    // SAFETY: no arguments.
    unsafe { GetTickCount64() }
}

/// The change, if the clock at `tick` says more than 2 minutes other than
/// it did at `base_tick` plus the time counted between.
fn change(base: DateTime<Utc>, base_tick: u64, clock: DateTime<Utc>, tick: u64) -> Option<Watched> {
    let counted = TimeDelta::milliseconds(i64::try_from(tick.saturating_sub(base_tick)).ok()?);
    let expected = base + counted;
    let local = |time: DateTime<Utc>| time.with_timezone(&Local).naive_local();
    ((clock - expected).abs() > SMALLEST).then(|| Watched::ClockChanged {
        from: local(expected),
        to: local(clock),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn records_only_a_large_change() {
        let base = Utc::now();
        // An hour back, ten seconds after the base.
        let back = change(base, 0, base - TimeDelta::hours(1), 10_000);
        assert!(matches!(back, Some(Watched::ClockChanged { .. })));
        // Put right by a few seconds.
        assert_eq!(change(base, 0, base + TimeDelta::seconds(13), 10_000), None);
        // Slept for 8 hours: the count went on too.
        assert_eq!(
            change(base, 0, base + TimeDelta::hours(8), 8 * 3_600_000),
            None
        );
    }
}
