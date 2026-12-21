//! The command line of `home-service`.

use std::ffi::OsString;
use std::path::PathBuf;

#[derive(Debug, PartialEq, Eq)]
pub enum Command {
    /// Registers the service for the user running this (as administrator).
    /// Without `app`, the app is `home-windows.exe` beside this program.
    Install { app: Option<PathBuf> },
    /// Stops the service and removes it.
    Uninstall,
    /// Run by the service manager: keeps `app` running for `user` (a SID).
    Run { user: String, app: PathBuf },
}

/// How the command is used (text/ja/windows/service.lang).
pub fn usage() -> &'static str {
    home_text::service::usage()
}

pub fn parse(arguments: impl IntoIterator<Item = OsString>) -> Result<Command, &'static str> {
    let mut arguments = arguments.into_iter();
    let verb = arguments.next().ok_or_else(usage)?;
    let mut user = None;
    let mut app = None;
    while let Some(name) = arguments.next() {
        let value = arguments.next().ok_or_else(usage)?;
        match name.to_str() {
            Some("--user") if user.is_none() => {
                user = Some(value.into_string().map_err(|_| usage())?)
            }
            Some("--app") if app.is_none() => app = Some(PathBuf::from(value)),
            _ => return Err(usage()),
        }
    }
    match (verb.to_str(), user, app) {
        (Some("install"), None, app) => Ok(Command::Install { app }),
        (Some("uninstall"), None, None) => Ok(Command::Uninstall),
        (Some("run"), Some(user), Some(app)) => Ok(Command::Run { user, app }),
        _ => Err(usage()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse_text(text: &[&str]) -> Result<Command, &'static str> {
        parse(text.iter().map(OsString::from))
    }

    #[test]
    fn reads_each_command() {
        assert_eq!(parse_text(&["install"]), Ok(Command::Install { app: None }));
        assert_eq!(
            parse_text(&["install", "--app", r"C:\home\home-windows.exe"]),
            Ok(Command::Install {
                app: Some(PathBuf::from(r"C:\home\home-windows.exe"))
            })
        );
        assert_eq!(parse_text(&["uninstall"]), Ok(Command::Uninstall));
        assert_eq!(
            parse_text(&["run", "--user", "S-1-5-21-1", "--app", r"C:\a.exe"]),
            Ok(Command::Run {
                user: "S-1-5-21-1".into(),
                app: PathBuf::from(r"C:\a.exe")
            })
        );
    }

    #[test]
    fn refuses_anything_else() {
        for wrong in [
            &[][..],
            &["start"],
            &["install", "--app"],
            &["install", "--user", "S-1"],
            &["uninstall", "--app", "x"],
            &["run", "--user", "S-1"],
            &["run", "--app", "a", "--app", "b", "--user", "S-1"],
        ] {
            assert_eq!(parse_text(wrong), Err(usage()), "{wrong:?}");
        }
    }
}
