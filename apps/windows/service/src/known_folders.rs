//! Program Files and ProgramData, from Windows itself: not from the
//! environment variables, which whoever runs the program can point
//! anywhere.

use std::path::PathBuf;

use windows::Win32::System::Com::CoTaskMemFree;
use windows::Win32::UI::Shell::{
    FOLDERID_ProgramData, FOLDERID_ProgramFiles, KF_FLAG_DEFAULT, SHGetKnownFolderPath,
};
use windows::core::GUID;

pub fn program_files() -> Option<PathBuf> {
    known(&FOLDERID_ProgramFiles)
}

pub fn program_data() -> Option<PathBuf> {
    known(&FOLDERID_ProgramData)
}

fn known(id: &GUID) -> Option<PathBuf> {
    // SAFETY: the path the call gives is read, then freed.
    unsafe {
        let path = SHGetKnownFolderPath(id, KF_FLAG_DEFAULT, None).ok()?;
        let text = path.to_string().ok();
        CoTaskMemFree(Some(path.0.cast()));
        text.map(PathBuf::from)
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn finds_the_folders_windows_knows() {
        for folder in [super::program_files(), super::program_data()] {
            let folder = folder.unwrap();
            assert!(folder.is_absolute() && folder.is_dir(), "{folder:?}");
        }
    }
}
