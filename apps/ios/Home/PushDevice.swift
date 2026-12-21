import Foundation

/// This device's token from Apple's push service, once given, for the page
/// to register on the server (`push_token`).
@MainActor
final class PushDevice {
    static let shared = PushDevice()
    var token: String?
}
