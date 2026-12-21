import Foundation

/// The devices' hold (制御, docs/device-control.md) as the site read it
/// from the server: the same shape the Windows app takes.
struct ControlState: Decodable, Equatable {
    let controlled: Bool
    /// When it last changed (ms): each press is a newer one.
    let changedAt: Int64
}
