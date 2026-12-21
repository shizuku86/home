import Foundation

/// A command the site's page sends to the app, as the Windows app's bridge
/// takes them (docs/windows-app-design.md 4). Only the devices' hold for
/// now; anything else is refused.
enum AppCommand: Equatable {
    /// The hold now and whose it is (nil: signed out).
    case controlChanged(ControlState?, user: String?)
    /// This device's push token, for the page to register.
    case pushToken

    /// Reads `{ command, args }`; nil for anything the app does not take.
    static func read(_ body: Any) -> AppCommand? {
        guard
            let message = body as? [String: Any],
            let command = message["command"] as? String,
            let args = message["args"] as? [String: Any]
        else { return nil }
        switch command {
        case "control_changed":
            let state = args["state"]
            if state == nil || state is NSNull { return .controlChanged(nil, user: nil) }
            guard let user = args["user"] as? String, !user.isEmpty else { return nil }
            return ControlState.read(state).map { .controlChanged($0, user: user) }
        case "push_token":
            return .pushToken
        default:
            return nil
        }
    }
}
