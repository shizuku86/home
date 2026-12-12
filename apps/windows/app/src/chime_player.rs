//! Plays the sound of what is ringing, over and over, until stopped:
//! Windows plays it from memory, so it sounds with every window closed.

use std::sync::Mutex;

use windows::Win32::Media::Audio::{PlaySoundW, SND_ASYNC, SND_LOOP, SND_MEMORY, SND_NODEFAULT};
use windows::core::PCWSTR;

use crate::chime_wave;

/// The sound playing and its file, kept alive while Windows plays it.
static PLAYING: Mutex<Option<(String, Vec<u8>)>> = Mutex::new(None);

/// Plays `sound`; already playing, it goes on.
pub fn play(sound: &str) {
    let mut playing = PLAYING.lock().unwrap_or_else(|p| p.into_inner());
    if playing.as_ref().is_some_and(|(now, _)| now == sound) {
        return;
    }
    silence();
    let file = chime_wave::wave(sound);
    // SAFETY: Windows reads the file from memory while it plays; it is
    // kept in `PLAYING` until the sound is stopped.
    unsafe {
        let _ = PlaySoundW(
            PCWSTR(file.as_ptr().cast()),
            None,
            SND_MEMORY | SND_ASYNC | SND_LOOP | SND_NODEFAULT,
        );
    }
    *playing = Some((sound.into(), file));
}

pub fn stop() {
    let mut playing = PLAYING.lock().unwrap_or_else(|p| p.into_inner());
    if playing.is_some() {
        silence();
        *playing = None;
    }
}

fn silence() {
    // SAFETY: stops whatever this app plays; no file is read.
    unsafe {
        let _ = PlaySoundW(PCWSTR::null(), None, SND_ASYNC);
    }
}
