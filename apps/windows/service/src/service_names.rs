//! The service's names in the service manager. The app looks it up by
//! `NAME` (shared in `home_night::names`) to know it is kept running.

pub use home_night::names::SERVICE as NAME;
pub const DISPLAY: &str = "home（睡眠と連動した制限）";
pub const DESCRIPTION: &str =
    "home.shizuku86.com の Windows アプリを、インストールした人のセッションで動かし続けます。";
