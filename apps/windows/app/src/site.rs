//! The site the app shows: home.shizuku86.com, the same web app as in a
//! browser. Pages of other sites open in the user's browser instead.

use tauri::Url;

/// Where the app opens.
pub const HOME: &str = "https://home.shizuku86.com/";

const HOST: &str = "home.shizuku86.com";

/// What to do with a page the web app goes to.
#[derive(Debug, PartialEq, Eq)]
pub enum Destination {
    /// The site itself: shown in the app.
    Inside,
    /// Another web page: opened in the user's browser.
    Browser,
    /// Anything else (a file, an app's own scheme): not opened at all.
    Nowhere,
}

/// Where a page belongs. Only the site over https stays in the app, so a
/// page of another site never runs where the app's own parts are.
pub fn destination(url: &Url) -> Destination {
    match url.scheme() {
        "https" if url.host_str() == Some(HOST) && url.port().is_none() => Destination::Inside,
        "https" | "http" => Destination::Browser,
        _ => Destination::Nowhere,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn of(text: &str) -> Destination {
        destination(&Url::parse(text).unwrap())
    }

    #[test]
    fn keeps_the_site_in_the_app() {
        assert_eq!(of(HOME), Destination::Inside);
        assert_eq!(
            of("https://home.shizuku86.com/library?x=1"),
            Destination::Inside
        );
    }

    #[test]
    fn sends_other_pages_to_the_browser() {
        assert_eq!(
            of("https://portfolio.shizuku86.com/@me"),
            Destination::Browser
        );
        assert_eq!(
            of("https://www.amazon.co.jp/dp/4088820452"),
            Destination::Browser
        );
        // Not the site: plain http, another port, a look-alike host.
        assert_eq!(of("http://home.shizuku86.com/"), Destination::Browser);
        assert_eq!(of("https://home.shizuku86.com:8443/"), Destination::Browser);
        assert_eq!(
            of("https://home.shizuku86.com.evil.test/"),
            Destination::Browser
        );
    }

    #[test]
    fn opens_nothing_else() {
        assert_eq!(of("file:///C:/Windows/notepad.exe"), Destination::Nowhere);
        assert_eq!(of("ms-settings:privacy"), Destination::Nowhere);
        assert_eq!(of("javascript:alert(1)"), Destination::Nowhere);
    }
}
