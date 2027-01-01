import Foundation

/// The evening's hours as iOS keeps them for the app (docs/evening.md 4):
/// at each start it runs the Monitor extension, with the app closed or
/// swiped away. Shared by the app, which registers them, and the extension.
/// Its raw value names both what is registered and its Screen Time store.
enum EveningActivity: String, CaseIterable {
    /// 22:00: the evening's routine.
    case lights = "evening.lights"
    /// 23:00 to 5:00: おやすみ.
    case bed = "evening.bed"

    private static let hour: TimeInterval = 60 * 60
    /// Japan's time ahead of UTC; it has no summer time.
    private static let japan = 9 * hour

    private var hours: (start: Double, end: Double) {
        switch self {
        case .lights: (22, 23)
        case .bed: (23, 24 + 5)
        }
    }

    /// When it begins next after `now`, and whether `now` is within one:
    /// by Japan's clock, wherever the device is.
    func next(after now: Date) -> (start: Date, end: Date, inside: Bool) {
        let day = 24 * Self.hour
        // The evening counted from 5:00, when the one before ends.
        let japan = now.timeIntervalSince1970 + Self.japan
        let midnight = ((japan - 5 * Self.hour) / day).rounded(.down) * day - Self.japan
        let start = midnight + hours.start * Self.hour
        let end = midnight + hours.end * Self.hour
        let begun = now.timeIntervalSince1970 >= start
        let later = begun ? day : 0
        return (
            Date(timeIntervalSince1970: start + later),
            Date(timeIntervalSince1970: end + later),
            begun && now.timeIntervalSince1970 < end
        )
    }
}
