//! The service's folder: `home` under ProgramData, which only SYSTEM and
//! administrators may change. Any user may make folders in ProgramData, so
//! one found there that SYSTEM or the administrators do not own is set
//! aside (renamed) and a new one is made: what a user put there first is
//! never taken as the restriction's state.

use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use windows::Win32::Foundation::{HLOCAL, LocalFree};
use windows::Win32::Security::Authorization::{GetNamedSecurityInfoW, SE_FILE_OBJECT};
use windows::Win32::Security::{
    IsWellKnownSid, OWNER_SECURITY_INFORMATION, PSECURITY_DESCRIPTOR, PSID,
    WinBuiltinAdministratorsSid, WinLocalSystemSid,
};
use windows::Win32::Storage::FileSystem::CreateDirectoryW;
use windows::core::HSTRING;

use crate::known_folders;
use crate::security_descriptor::SecurityDescriptor;

/// Owned by the administrators; SYSTEM and the administrators may do
/// anything, no one else anything, and nothing is inherited from above.
const SDDL: &str = "O:BAD:P(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)";

pub fn open() -> Result<PathBuf, String> {
    let folder = known_folders::program_data()
        .ok_or("ProgramData が見つかりません。")?
        .join("home");
    if folder.exists() && !owned_by_system(&folder) {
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
    Ok(folder)
}

/// Whether SYSTEM or the administrators own `folder`.
fn owned_by_system(folder: &std::path::Path) -> bool {
    let mut owner = PSID::default();
    let mut descriptor = PSECURITY_DESCRIPTOR::default();
    // SAFETY: `descriptor` is freed below; `owner` points into it.
    let read = unsafe {
        GetNamedSecurityInfoW(
            &HSTRING::from(folder.as_os_str()),
            SE_FILE_OBJECT,
            OWNER_SECURITY_INFORMATION,
            Some(&mut owner),
            None,
            None,
            None,
            &mut descriptor,
        )
    };
    let owned = read.is_ok()
        // SAFETY: `owner` is valid while `descriptor` is.
        && unsafe {
            IsWellKnownSid(owner, WinLocalSystemSid).as_bool()
                || IsWellKnownSid(owner, WinBuiltinAdministratorsSid).as_bool()
        };
    if !descriptor.0.is_null() {
        // SAFETY: allocated by the call above.
        unsafe { LocalFree(Some(HLOCAL(descriptor.0))) };
    }
    owned
}
