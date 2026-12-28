import Foundation

/// A command the site's page sends to the app, as the Windows app's bridge
/// takes them (docs/windows-app-design.md 4). The devices' hold, the
/// newest sleep record and the morning; anything else is refused.
enum AppCommand: Equatable {
    /// The hold now and whose it is (nil: signed out).
    case controlChanged(ControlState?, user: String?)
    /// The newest sleep record (nil: none yet) and whose it is (nil:
    /// signed out).
    case sleepChanged(SleepMark?, user: String?)
    /// The morning routine as the page works it out (nil: signed out).
    case morningChanged(MorningState?)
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
        case "sleep_changed":
            // `{ state: { user, record } }`; a null state is signed out.
            guard let state = args["state"] else { return nil }
            if state is NSNull { return .sleepChanged(nil, user: nil) }
            guard
                let fields = state as? [String: Any],
                let user = fields["user"] as? String, !user.isEmpty
            else { return nil }
            let record = fields["record"]
            if record == nil || record is NSNull { return .sleepChanged(nil, user: user) }
            return SleepMark.read(record).map { .sleepChanged($0, user: user) }
        case "morning_changed":
            // `{ state: { user, until, from } }`; a null state is signed out.
            guard let state = args["state"] else { return nil }
            if state is NSNull { return .morningChanged(nil) }
            return MorningState.read(state).map { .morningChanged($0) }
        case "push_token":
            return .pushToken
        default:
            return nil
        }
    }
}
