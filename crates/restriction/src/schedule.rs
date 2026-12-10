use chrono::Weekday;
use serde::{Deserialize, Serialize};

use crate::NightTimes;

/// The night times of each day of the week, Monday first. A night uses the
/// times of the day its evening falls on.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Schedule {
    days: [NightTimes; 7],
}

impl Schedule {
    /// The same times every day.
    pub fn every_day(times: NightTimes) -> Self {
        Self { days: [times; 7] }
    }

    /// This schedule, with other times on one day.
    pub fn with_day(mut self, day: Weekday, times: NightTimes) -> Self {
        self.days[day.num_days_from_monday() as usize] = times;
        self
    }

    /// The times of the night whose evening is on `day`.
    pub fn on(&self, day: Weekday) -> NightTimes {
        self.days[day.num_days_from_monday() as usize]
    }

    /// Every day with its times.
    pub fn days(&self) -> impl Iterator<Item = (Weekday, NightTimes)> + '_ {
        self.days
            .iter()
            .enumerate()
            .map(|(index, times)| (weekday(index), *times))
    }
}

fn weekday(index: usize) -> Weekday {
    (0..index).fold(Weekday::Mon, |day, _| day.succ())
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveTime;

    fn times(bed: u32) -> NightTimes {
        let hour = |h| NaiveTime::from_hms_opt(h, 0, 0).unwrap();
        NightTimes::new(hour(bed), hour(7))
    }

    #[test]
    fn keeps_a_day_of_its_own() {
        let schedule = Schedule::every_day(times(23)).with_day(Weekday::Fri, times(1));
        assert_eq!(schedule.on(Weekday::Thu), times(23));
        assert_eq!(schedule.on(Weekday::Fri), times(1));
        let days: Vec<_> = schedule.days().map(|(day, _)| day).collect();
        assert_eq!(days.first(), Some(&Weekday::Mon));
        assert_eq!(days.last(), Some(&Weekday::Sun));
    }
}
