//! The service's folder: `home` under ProgramData, which only SYSTEM and
//! administrators may change. Any user may make folders in ProgramData, so
//! one found there that is not trusted (`folder_trust`) is set aside
//! (renamed) and a new one is made: what a user put or could change there
//! is never taken as the restriction's state.

use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use windows::Win32::Storage::FileSystem::CreateDirectoryW;
use windows::core::HSTRING;

use crate::security_descriptor::SecurityDescriptor;
use crate::{folder_trust, known_folders};

/// Owned by the administrators; SYSTEM and the administrators may do
/// anything, no one else anything, and nothing is inherited from above.
const SDDL: &str = "O:BAD:P(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)";

pub fn open() -> Result<PathBuf, String> {
    let folder = known_folders::program_data()
        .ok_or(home_text::service::no_program_data())?
        .join("home");
    if folder.exists() && !folder_trust::is_trusted(&folder) {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |time| time.as_secs());
        fs::rename(
            &folder,
            folder.with_file_name(format!("home.set-aside-{stamp}")),
        )
        .map_err(|error| format!("the data folder could not be set aside: {error}"))?;
    }
    if !folder.exists() {
        let descriptor = SecurityDescriptor::from_sddl(SDDL).map_err(|error| error.to_string())?;
        let attributes = descriptor.attributes();
        // SAFETY: `attributes` points at `descriptor`, alive across the call.
        unsafe { CreateDirectoryW(&HSTRING::from(folder.as_os_str()), Some(&attributes)) }
            .map_err(|error| format!("the data folder could not be made: {error}"))?;
    }
    // Made by someone else between the two steps: not used.
    if !folder_trust::is_trusted(&folder) {
        return Err("the data folder is not trusted".into());
    }
    Ok(folder)
}
