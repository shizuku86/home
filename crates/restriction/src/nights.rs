use chrono::{Datelike, Duration, NaiveDate, NaiveDateTime, NaiveTime};

use crate::settings::WARNING_MINUTES;
use crate::{Night, Settings};

/// The nights the settings put on the calendar.
pub struct Nights<'a> {
    settings: &'a Settings,
}

impl<'a> Nights<'a> {
    pub fn of(settings: &'a Settings) -> Self {
        Self { settings }
    }

    /// The night whose evening is `evening`, if that day has one.
    pub fn on(&self, evening: NaiveDate) -> Option<Night> {
        let noon = evening.and_time(NaiveTime::from_hms_opt(12, 0, 0).expect("noon"));
        let times = self.settings.schedule.on(evening.weekday())?;
        let bed = noon + Duration::minutes(times.bed_offset());
        Some(Night {
            warns_at: bed - Duration::minutes(WARNING_MINUTES),
            starts_at: noon + Duration::minutes(self.settings.start_offset(&times)),
            wake_at: noon + Duration::minutes(times.wake_offset()),
        })
    }

    /// The night whose restriction is on at `now`.
    pub fn during(&self, now: NaiveDateTime) -> Option<Night> {
        self.near(now)
            .find(|night| night.starts_at <= now && now < night.wake_at)
    }

    /// The night whose warning shows at `now`.
    pub fn warning(&self, now: NaiveDateTime) -> Option<Night> {
        self.near(now)
            .find(|night| night.warns_at <= now && now < night.starts_at)
    }

    /// The first wake time after `now`, if it comes within `within`.
    pub fn next_wake(&self, now: NaiveDateTime, within: Duration) -> Option<NaiveDateTime> {
        self.near(now)
            .map(|night| night.wake_at)
            .filter(|wake| *wake > now && *wake <= now + within)
            .min()
    }

    /// Every night that can touch `now`: a night ends within two days of
    /// its evening's noon.
    fn near(&self, now: NaiveDateTime) -> impl Iterator<Item = Night> + '_ {
        let today = now.date();
        (-2..=1).filter_map(move |days| self.on(today + Duration::days(days)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::NightTimes;
    use chrono::Weekday;

    fn time(text: &str) -> NaiveDateTime {
        NaiveDateTime::parse_from_str(text, "%Y-%m-%d %H:%M").unwrap()
    }

    fn at(h: u32, m: u32) -> NaiveTime {
        NaiveTime::from_hms_opt(h, m, 0).unwrap()
    }

    #[test]
    fn places_a_night_from_its_evening() {
        // 2026-12-10 is a Thursday. Defaults: 23:00 to 07:00, grace 15.
        let settings = Settings::default();
        let night = Nights::of(&settings)
            .on(time("2026-12-10 00:00").date())
            .unwrap();
        assert_eq!(night.warns_at, time("2026-12-10 22:30"));
        assert_eq!(night.starts_at, time("2026-12-10 23:15"));
        assert_eq!(night.wake_at, time("2026-12-11 07:00"));
    }

    #[test]
    fn uses_the_times_of_the_evenings_day() {
        let mut settings = Settings::default();
        settings.schedule = settings
            .schedule
            .with_day(Weekday::Fri, Some(NightTimes::new(at(1, 0), at(10, 0))));
        let nights = Nights::of(&settings);
        // Friday's night starts on Saturday at 01:15 and ends at 10:00.
        let friday = nights.on(time("2026-12-11 00:00").date()).unwrap();
        assert_eq!(friday.starts_at, time("2026-12-12 01:15"));
        assert_eq!(friday.wake_at, time("2026-12-12 10:00"));
        // Thursday's night is not moved.
        assert!(nights.during(time("2026-12-11 06:00")).is_some());
        assert!(nights.during(time("2026-12-11 23:30")).is_none());
        assert_eq!(nights.during(time("2026-12-12 02:00")), Some(friday));
    }

    #[test]
    fn finds_the_night_and_its_warning() {
        let settings = Settings::default();
        let nights = Nights::of(&settings);
        assert!(nights.warning(time("2026-12-10 22:29")).is_none());
        assert!(nights.warning(time("2026-12-10 22:30")).is_some());
        assert!(nights.during(time("2026-12-10 23:14")).is_none());
        assert!(nights.during(time("2026-12-10 23:15")).is_some());
        assert!(nights.during(time("2026-12-11 03:00")).is_some());
        assert!(nights.during(time("2026-12-11 07:00")).is_none());
    }

    #[test]
    fn has_no_night_on_a_day_without_times() {
        let mut settings = Settings::default();
        settings.schedule = settings.schedule.with_day(Weekday::Thu, None);
        let nights = Nights::of(&settings);
        assert_eq!(nights.on(time("2026-12-10 00:00").date()), None);
        assert!(nights.during(time("2026-12-11 03:00")).is_none());
        assert!(nights.warning(time("2026-12-10 22:45")).is_none());
        // Wednesday's night is still there.
        assert!(nights.during(time("2026-12-10 03:00")).is_some());
        let none = Settings::without_nights();
        assert!(Nights::of(&none).during(time("2026-12-11 03:00")).is_none());
    }

    #[test]
    fn finds_a_wake_time_only_close_enough() {
        let settings = Settings::default();
        let nights = Nights::of(&settings);
        let twelve = Duration::hours(12);
        assert_eq!(
            nights.next_wake(time("2026-12-10 22:00"), twelve),
            Some(time("2026-12-11 07:00"))
        );
        assert_eq!(nights.next_wake(time("2026-12-10 14:00"), twelve), None);
    }
}
