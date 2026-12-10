use chrono::NaiveDateTime;

use crate::NightError;

const FORMAT: &str = "%Y-%m-%dT%H:%M:%S";

/// A local time from text such as `2026-12-10T23:15:00`.
pub fn parse(text: &str) -> Result<NaiveDateTime, NightError> {
    NaiveDateTime::parse_from_str(text, FORMAT).map_err(|_| NightError::BadTime {
        text: text.to_owned(),
    })
}

/// A local time as text, the way `parse` reads it.
pub fn format(time: NaiveDateTime) -> String {
    time.format(FORMAT).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_it_writes() {
        let time = parse("2026-12-10T23:15:00").unwrap();
        assert_eq!(format(time), "2026-12-10T23:15:00");
    }

    #[test]
    fn refuses_other_text() {
        assert!(parse("2026-12-10 23:15").is_err());
        assert!(parse("").is_err());
    }
}
