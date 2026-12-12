//! One JSON value per line, both ways over the pipe, with a limit on what
//! is read: a line longer than that is refused.

use std::io::{self, BufRead, Read, Write};

use serde::Serialize;
use serde::de::DeserializeOwned;

/// The longest line taken.
pub const LONGEST: usize = 64 * 1024;

pub fn read<T: DeserializeOwned>(from: &mut impl BufRead) -> io::Result<T> {
    let mut line = Vec::new();
    from.by_ref()
        .take(LONGEST as u64 + 1)
        .read_until(b'\n', &mut line)?;
    if line.last() != Some(&b'\n') {
        return Err(io::Error::new(io::ErrorKind::InvalidData, "no whole line"));
    }
    serde_json::from_slice(&line).map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error))
}

pub fn write(to: &mut impl Write, value: &impl Serialize) -> io::Result<()> {
    let mut line = serde_json::to_vec(value).map_err(io::Error::other)?;
    line.push(b'\n');
    to.write_all(&line)?;
    to.flush()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_back_what_it_wrote() {
        let mut buffer = Vec::new();
        write(&mut buffer, &vec![1, 2]).unwrap();
        assert_eq!(
            read::<Vec<i32>>(&mut buffer.as_slice()).unwrap(),
            vec![1, 2]
        );
    }

    #[test]
    fn refuses_a_cut_or_long_line() {
        assert!(read::<i32>(&mut b"12".as_slice()).is_err());
        let long = format!("\"{}\"\n", "a".repeat(LONGEST));
        assert!(read::<String>(&mut long.as_bytes()).is_err());
    }
}
