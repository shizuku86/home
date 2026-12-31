import Foundation

/// The newest sleep record's times as the page hands them over
/// (`sleep_changed`, the Windows app's shape), and whether they say the
/// user is asleep: an おやすみ without its おはよう, pressed in the last 12
/// hours (docs/device-control.md 5; the Windows app's sleep_follow.rs).
struct SleepMark: Decodable, Equatable {
    /// おやすみ (ms), if pressed.
    let sleptAt: Int64?
    /// おはよう (ms), if pressed.
    let wokeAt: Int64?

    /// A press this old or older is not followed (a night left open for days
    /// does not shield the device).
    static let fresh: Int64 = 12 * 60 * 60_000
    /// A press this far ahead of the device's clock is still taken.
    static let ahead: Int64 = 5 * 60_000

    /// Whether a press at `at` is still followed at `now` (ms).
    static func isFresh(_ at: Int64, now: Int64) -> Bool {
        at <= now + ahead && now - at < fresh
    }

    static func read(_ value: Any?) -> SleepMark? {
        decodeJSONValue(value)
    }

    /// Asleep at `now` (ms).
    func asleep(now: Int64) -> Bool {
        guard wokeAt == nil, let sleptAt else { return false }
        return Self.isFresh(sleptAt, now: now)
    }
}

/// An hour of the evening, as the server's notification tells of it
/// (docs/evening.md).
struct EveningHour: Decodable, Equatable {
    /// When the evening lets the device go, done or not (ms).
    let until: Int64

    static func read(_ value: Any?) -> EveningHour? {
        decodeJSONValue(value)
    }

    /// The evening `now` is in: from 22:00 to 5:00 in Japan, wherever the
    /// device's clock is (apps/shared/evening-hours.ts). Nil: not evening.
    static func current(_ now: Date) -> EveningHour? {
        let hour: Int64 = 60 * 60_000
        let day = 24 * hour
        let japan = Int64((now.timeIntervalSince1970 * 1000).rounded()) + 9 * hour
        // Counted from 5:00, when the one before ends.
        let start = (japan - 5 * hour) / day * day + 5 * hour
        guard japan >= start + 17 * hour else { return nil }
        return EveningHour(until: start + day - 9 * hour)
    }
}

/// おやすみ or おはよう as a notification passes it on (the server keeps
/// nothing).
struct SleepPress: Decodable, Equatable {
    /// おやすみ (true) or おはよう (false).
    let asleep: Bool
    /// The time the press recorded (ms).
    let at: Int64
    /// When the server passed it on (ms): a newer one wins.
    let changedAt: Int64

    static func read(_ value: Any?) -> SleepPress? {
        decodeJSONValue(value)
    }
}
