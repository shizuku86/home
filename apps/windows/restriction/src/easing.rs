use crate::Settings;

/// Whether `new` makes the restriction easier than `old` anywhere: a night
/// that starts later or ends earlier on some day, a shorter wait, a longer
/// unlock or a shorter phrase. Such a change takes effect a day later
/// (`SettingsBook`), so it cannot be made just before bed.
pub fn eases(old: &Settings, new: &Settings) -> bool {
    let shorter_night = new.schedule.days().any(|(day, times)| {
        new.start_offset(day) > old.start_offset(day)
            || times.wake_offset() < old.schedule.on(day).wake_offset()
    });
    shorter_night
        || new.wait_minutes < old.wait_minutes
        || new.unlock_minutes > old.unlock_minutes
        || new.phrase.trim().chars().count() < old.phrase.trim().chars().count()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::NightTimes;
    use chrono::{NaiveTime, Weekday};

    fn at(h: u32, m: u32) -> NaiveTime {
        NaiveTime::from_hms_opt(h, m, 0).unwrap()
    }

    fn with(change: impl FnOnce(&mut Settings)) -> Settings {
        let mut settings = Settings::default();
        change(&mut settings);
        settings
    }

    fn on_saturday(bed: NaiveTime, wake: NaiveTime) -> Settings {
        with(|s| {
            s.schedule = s
                .schedule
                .clone()
                .with_day(Weekday::Sat, NightTimes::new(bed, wake))
        })
    }

    #[test]
    fn eases_a_shorter_night() {
        let old = Settings::default(); // 23:00 to 07:00, grace 15
        assert!(eases(&old, &on_saturday(at(23, 30), at(7, 0))));
        assert!(eases(&old, &on_saturday(at(23, 0), at(6, 30))));
        // A night after midnight starts later, not earlier.
        assert!(eases(&old, &on_saturday(at(0, 30), at(7, 0))));
        assert!(eases(&old, &with(|s| s.grace_minutes = 30)));
    }

    #[test]
    fn eases_the_emergency_unlock() {
        let old = Settings::default();
        assert!(eases(&old, &with(|s| s.wait_minutes = 4)));
        assert!(eases(&old, &with(|s| s.unlock_minutes = 30)));
        assert!(eases(
            &old,
            &with(|s| s.phrase = "もう少しだけ起きていたいです".into())
        ));
    }

    #[test]
    fn does_not_ease_a_stricter_change() {
        let old = Settings::default();
        assert!(!eases(&old, &old));
        assert!(!eases(&old, &on_saturday(at(22, 0), at(8, 0))));
        assert!(!eases(&old, &with(|s| s.grace_minutes = 0)));
        assert!(!eases(&old, &with(|s| s.wait_minutes = 10)));
        assert!(!eases(&old, &with(|s| s.unlock_minutes = 5)));
    }

    #[test]
    fn eases_a_night_moved_later_as_a_whole() {
        // Later to bed and later up: the start moved, so it eases.
        assert!(eases(
            &Settings::default(),
            &on_saturday(at(0, 0), at(8, 0))
        ));
    }
}
