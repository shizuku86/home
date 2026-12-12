//! The sound of an alarm or a timer, as one second of a WAV file to play
//! over and over: the same tones as the web's (apps/web/src/lib/clock/chime.ts).

const RATE: u32 = 22_050;

/// Each sound: tones (Hz) and their offsets (s) in the second.
fn pattern(sound: &str) -> &'static [(f32, f32)] {
    match sound {
        "bell" => &[(1318.0, 0.0), (1046.0, 0.35)],
        "soft" => &[(523.0, 0.0)],
        _ => &[(880.0, 0.0), (880.0, 0.15), (880.0, 0.3), (880.0, 0.45)],
    }
}

/// One second of `sound`, as a whole WAV file (16-bit mono).
pub fn wave(sound: &str) -> Vec<u8> {
    let count = RATE as usize;
    let mut samples = vec![0.0f32; count];
    for &(frequency, offset) in pattern(sound) {
        let start = (offset * RATE as f32) as usize;
        let length = (0.25 * RATE as f32) as usize;
        for i in 0..length.min(count.saturating_sub(start)) {
            let t = i as f32 / RATE as f32;
            // A quick rise, then fading away.
            let volume = (t / 0.02).min(1.0) * (-t * 18.0).exp() * 0.3;
            samples[start + i] += (t * frequency * std::f32::consts::TAU).sin() * volume;
        }
    }
    let data: Vec<u8> = samples
        .iter()
        .flat_map(|s| ((s.clamp(-1.0, 1.0) * f32::from(i16::MAX)) as i16).to_le_bytes())
        .collect();
    let mut file = Vec::with_capacity(44 + data.len());
    let size = |n: usize| u32::try_from(n).unwrap_or(u32::MAX).to_le_bytes();
    file.extend_from_slice(b"RIFF");
    file.extend_from_slice(&size(36 + data.len()));
    file.extend_from_slice(b"WAVEfmt ");
    file.extend_from_slice(&16u32.to_le_bytes());
    file.extend_from_slice(&1u16.to_le_bytes()); // PCM
    file.extend_from_slice(&1u16.to_le_bytes()); // mono
    file.extend_from_slice(&RATE.to_le_bytes());
    file.extend_from_slice(&(RATE * 2).to_le_bytes());
    file.extend_from_slice(&2u16.to_le_bytes());
    file.extend_from_slice(&16u16.to_le_bytes());
    file.extend_from_slice(b"data");
    file.extend_from_slice(&size(data.len()));
    file.extend_from_slice(&data);
    file
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn makes_a_second_of_each_sound() {
        for sound in ["bell", "beep", "soft"] {
            let file = wave(sound);
            assert_eq!(&file[..4], b"RIFF");
            assert_eq!(file.len(), 44 + RATE as usize * 2);
            assert!(file[44..].iter().any(|b| *b != 0), "{sound}");
        }
        assert_ne!(wave("bell"), wave("soft"));
    }
}
