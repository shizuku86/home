import Foundation

/// The devices' hold (制御, docs/device-control.md) as the site read it
/// from the server: the same shape the Windows app takes.
struct ControlState: Decodable, Equatable {
    let controlled: Bool
    /// When it last changed (ms): each press is a newer one.
    let changedAt: Int64

    /// Reads it from JSON-like values (the page's message, a notification).
    static func read(_ value: Any?) -> ControlState? {
        guard
            let value, !(value is NSNull),
            JSONSerialization.isValidJSONObject(value),
            let data = try? JSONSerialization.data(withJSONObject: value)
        else { return nil }
        return try? JSONDecoder().decode(ControlState.self, from: data)
    }
}
