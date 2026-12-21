/// Whose hold this device follows, and the newest change taken
/// (docs/device-control.md 4). Decides only; `ControlShield` does it.
struct ControlFollower: Equatable {
    /// The user signed in on this device (nil: signed out).
    private(set) var user: String?
    /// The newest change followed for that user (ms).
    private(set) var newest: Int64 = 0

    init(user: String? = nil, newest: Int64 = 0) {
        self.user = user
        self.newest = newest
    }

    /// What to do with a hold read or told.
    enum Step: Equatable {
        /// Shield or free the device.
        case set(held: Bool)
        /// Not this user's, or older than one followed: nothing.
        case ignore
    }

    /// The page signed out for sure: nothing is followed or held.
    mutating func signOut() {
        user = nil
        newest = 0
    }

    /// The hold the page read for `user`; a new user starts afresh.
    mutating func read(_ state: ControlState, user: String) -> Step {
        if self.user != user {
            self.user = user
            newest = 0
        }
        return take(state)
    }

    /// The hold a notification told for `user`: only the signed-in user's.
    mutating func told(_ state: ControlState, user: String) -> Step {
        guard self.user == user else { return .ignore }
        return take(state)
    }

    private mutating func take(_ state: ControlState) -> Step {
        guard state.changedAt >= newest else { return .ignore }
        newest = state.changedAt
        return .set(held: state.controlled)
    }
}
