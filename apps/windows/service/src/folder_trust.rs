//! Whether a folder can be trusted with the service's state: owned by
//! SYSTEM or the administrators, inheriting nothing from above, and
//! letting no one else in (its allow entries name only SYSTEM or the
//! administrators; deny entries are fine). Then only they can have put
//! or changed anything in it.

use std::path::Path;

use windows::Win32::Foundation::{HLOCAL, LocalFree};
use windows::Win32::Security::Authorization::{GetNamedSecurityInfoW, SE_FILE_OBJECT};
use windows::Win32::Security::{
    ACCESS_ALLOWED_ACE, ACE_HEADER, ACL, ACL_SIZE_INFORMATION, AclSizeInformation,
    DACL_SECURITY_INFORMATION, GetAce, GetAclInformation, GetSecurityDescriptorControl,
    IsWellKnownSid, OWNER_SECURITY_INFORMATION, PSECURITY_DESCRIPTOR, PSID, SE_DACL_PROTECTED,
    WinBuiltinAdministratorsSid, WinLocalSystemSid,
};
use windows::core::HSTRING;

const ACCESS_ALLOWED_ACE_TYPE: u8 = 0;
const ACCESS_DENIED_ACE_TYPE: u8 = 1;

pub fn is_trusted(folder: &Path) -> bool {
    let mut owner = PSID::default();
    let mut dacl: *mut ACL = std::ptr::null_mut();
    let mut descriptor = PSECURITY_DESCRIPTOR::default();
    // SAFETY: `descriptor` is freed below; `owner` and `dacl` point into it.
    let read = unsafe {
        GetNamedSecurityInfoW(
            &HSTRING::from(folder.as_os_str()),
            SE_FILE_OBJECT,
            OWNER_SECURITY_INFORMATION | DACL_SECURITY_INFORMATION,
            Some(&mut owner),
            None,
            Some(&mut dacl),
            None,
            &mut descriptor,
        )
    };
    // SAFETY: every pointer read here lives in `descriptor`.
    let trusted = read.is_ok()
        && !dacl.is_null()
        && unsafe { is_system(owner) && is_protected(descriptor) && lets_in_only_system(dacl) };
    if !descriptor.0.is_null() {
        // SAFETY: allocated by the call above.
        unsafe { LocalFree(Some(HLOCAL(descriptor.0))) };
    }
    trusted
}

unsafe fn is_system(sid: PSID) -> bool {
    // SAFETY: `sid` is valid, as the caller says.
    unsafe {
        IsWellKnownSid(sid, WinLocalSystemSid).as_bool()
            || IsWellKnownSid(sid, WinBuiltinAdministratorsSid).as_bool()
    }
}

unsafe fn is_protected(descriptor: PSECURITY_DESCRIPTOR) -> bool {
    let mut control = 0u16;
    let mut revision = 0u32;
    // SAFETY: `descriptor` is valid, as the caller says.
    unsafe { GetSecurityDescriptorControl(descriptor, &mut control, &mut revision) }.is_ok()
        && control & SE_DACL_PROTECTED.0 != 0
}

unsafe fn lets_in_only_system(dacl: *mut ACL) -> bool {
    let mut size = ACL_SIZE_INFORMATION::default();
    // SAFETY: `size` is the class's structure.
    if unsafe {
        GetAclInformation(
            dacl,
            (&raw mut size).cast(),
            size_of::<ACL_SIZE_INFORMATION>() as u32,
            AclSizeInformation,
        )
    }
    .is_err()
    {
        return false;
    }
    (0..size.AceCount).all(|index| {
        let mut ace = std::ptr::null_mut();
        // SAFETY: `index` is below the count; `ace` points into `dacl`.
        if unsafe { GetAce(dacl, index, &mut ace) }.is_err() {
            return false;
        }
        // SAFETY: every entry starts with a header.
        let kind = unsafe { (*ace.cast::<ACE_HEADER>()).AceType };
        match kind {
            ACCESS_DENIED_ACE_TYPE => true,
            ACCESS_ALLOWED_ACE_TYPE => {
                // SAFETY: an allow entry; its SID starts at `SidStart`.
                let sid = unsafe { &raw mut (*ace.cast::<ACCESS_ALLOWED_ACE>()).SidStart };
                unsafe { is_system(PSID(sid.cast())) }
            }
            _ => false,
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn does_not_trust_a_folder_a_user_made() {
        // The test's temporary folder belongs to the user running it.
        assert!(!is_trusted(&std::env::temp_dir()));
    }
}
