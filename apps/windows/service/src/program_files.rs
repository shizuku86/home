//! The Program Files folder, from Windows itself: not from the
//! `ProgramFiles` environment variable, which whoever runs the program can
//! point anywhere.

use std::path::PathBuf;

use windows::Win32::System::Com::CoTaskMemFree;
use windows::Win32::UI::Shell::{FOLDERID_ProgramFiles, KF_FLAG_DEFAULT, SHGetKnownFolderPath};

pub fn folder() -> Option<PathBuf> {
    // SAFETY: the path the call gives is read, then freed.
    unsafe {
        let path = SHGetKnownFolderPath(&FOLDERID_ProgramFiles, KF_FLAG_DEFAULT, None).ok()?;
        let text = path.to_string().ok();
        CoTaskMemFree(Some(path.0.cast()));
        text.map(PathBuf::from)
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn finds_the_folder_windows_knows() {
        let folder = super::folder().unwrap();
        assert!(folder.is_absolute() && folder.is_dir(), "{folder:?}");
    }
}
