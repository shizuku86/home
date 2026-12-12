//! The names the app and the service find each other by.

/// The service's name in the service manager.
pub const SERVICE: &str = "home-service";

/// The pipe the service answers on: only SYSTEM and the user who installed
/// the service may open it.
pub const PIPE: &str = r"\\.\pipe\home-service";
