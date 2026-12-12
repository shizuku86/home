//! A trial cover: the screens covered for a few minutes with no night, to
//! try the restriction screen, the watch and the stopped keys without
//! writing to the sleep records. It is kept in memory only, so restarting
//! the app ends it, and it never records an event.

use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};

#[derive(Default)]
pub struct TrialCover {
    until: Mutex<Option<Instant>>,
}

impl TrialCover {
    /// Covers from `now` for `minutes`; a trial already on starts over.
    pub fn start(&self, minutes: u64, now: Instant) {
        *self.until() = Some(now + Duration::from_secs(minutes * 60));
    }

    /// Ends the trial now.
    pub fn end(&self) {
        *self.until() = None;
    }

    /// The whole seconds left, or `None` when no trial is on.
    pub fn seconds_left(&self, now: Instant) -> Option<u64> {
        let mut until = self.until();
        match *until {
            Some(end) if end > now => Some((end - now).as_secs_f64().ceil() as u64),
            Some(_) => {
                *until = None;
                None
            }
            None => None,
        }
    }

    fn until(&self) -> MutexGuard<'_, Option<Instant>> {
        self.until
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ends_by_itself_after_the_minutes() {
        let trial = TrialCover::default();
        let start = Instant::now();
        assert_eq!(trial.seconds_left(start), None);
        trial.start(1, start);
        assert_eq!(trial.seconds_left(start), Some(60));
        assert_eq!(
            trial.seconds_left(start + Duration::from_millis(30_500)),
            Some(30)
        );
        assert_eq!(trial.seconds_left(start + Duration::from_secs(60)), None);
        // Over is over, even if asked about an earlier moment.
        assert_eq!(trial.seconds_left(start), None);
    }

    #[test]
    fn ends_when_asked_and_starts_over() {
        let trial = TrialCover::default();
        let start = Instant::now();
        trial.start(5, start);
        trial.end();
        assert_eq!(trial.seconds_left(start), None);
        trial.start(1, start);
        trial.start(5, start + Duration::from_secs(10));
        assert_eq!(
            trial.seconds_left(start + Duration::from_secs(10)),
            Some(300)
        );
    }
}
