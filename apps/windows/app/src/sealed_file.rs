//! A file only this Windows user can read: sealed with DPAPI (the user's
//! own protection), written beside it and then put in its place, so a
//! stop midway leaves the last whole one.

use std::fs;
use std::io;
use std::path::Path;
use std::slice;

use windows::Win32::Foundation::{HLOCAL, LocalFree};
use windows::Win32::Security::Cryptography::{
    CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN, CryptProtectData, CryptUnprotectData,
};
use windows::core::PCWSTR;

/// What `path` holds, unsealed; none if it is missing or not this user's.
pub fn read(path: &Path) -> Option<Vec<u8>> {
    let sealed = fs::read(path).ok()?;
    unseal(&sealed)
}

pub fn write(path: &Path, data: &[u8]) -> io::Result<()> {
    let sealed = seal(data).ok_or_else(|| io::Error::other("the data could not be sealed"))?;
    let next = path.with_extension("next");
    fs::write(&next, sealed)?;
    fs::rename(&next, path)
}

pub fn remove(path: &Path) {
    let _ = fs::remove_file(path);
}

fn blob(data: &[u8]) -> CRYPT_INTEGER_BLOB {
    CRYPT_INTEGER_BLOB {
        cbData: u32::try_from(data.len()).unwrap_or(u32::MAX),
        pbData: data.as_ptr().cast_mut(),
    }
}

/// Copies out what Windows gave and frees it.
fn taken(out: CRYPT_INTEGER_BLOB) -> Vec<u8> {
    // SAFETY: Windows gave `cbData` bytes at `pbData`, freed here once.
    unsafe {
        let bytes = slice::from_raw_parts(out.pbData, out.cbData as usize).to_vec();
        let _ = LocalFree(Some(HLOCAL(out.pbData.cast())));
        bytes
    }
}

fn seal(data: &[u8]) -> Option<Vec<u8>> {
    let input = blob(data);
    let mut out = CRYPT_INTEGER_BLOB::default();
    // SAFETY: `input` points into `data`, alive across the call; Windows
    // fills `out`.
    unsafe {
        CryptProtectData(
            &input,
            PCWSTR::null(),
            None,
            None,
            None,
            CRYPTPROTECT_UI_FORBIDDEN,
            &mut out,
        )
    }
    .ok()?;
    Some(taken(out))
}

fn unseal(sealed: &[u8]) -> Option<Vec<u8>> {
    let input = blob(sealed);
    let mut out = CRYPT_INTEGER_BLOB::default();
    // SAFETY: as in `seal`.
    unsafe {
        CryptUnprotectData(
            &input,
            None,
            None,
            None,
            None,
            CRYPTPROTECT_UI_FORBIDDEN,
            &mut out,
        )
    }
    .ok()?;
    Some(taken(out))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_what_it_seals_unreadable_on_disk() {
        let path = std::env::temp_dir().join(format!("home-sealed-{}.bin", std::process::id()));
        write(&path, b"07:00 morning").unwrap();
        let on_disk = fs::read(&path).unwrap();
        assert!(!on_disk.windows(5).any(|w| w == b"07:00"));
        assert_eq!(read(&path).unwrap(), b"07:00 morning");
        remove(&path);
        assert!(read(&path).is_none());
    }
}
