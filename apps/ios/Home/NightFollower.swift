/// Whether this device is shielded for the night, and until when
/// (docs/device-control.md 5). Decides only; `NightShield` does it.
///
/// Two clocks are never compared: the sleep records the page reads are the
/// truth and taken as they are; notifications are ordered among themselves
/// by the server's time. The shield ends by itself 12 hours after its
/// おやすみ, on this device's clock (as the Windows app does).
struct NightFollower: Codable, Equatable {
    /// The user signed in on this device (nil: signed out).
    private(set) var user: String?
    /// The newest notification taken for that user (server ms).
    private(set) var newestTold: Int64 = 0
    /// While shielded, when the shield ends (ms, this device's clock).
    private(set) var until: Int64?

    var held: Bool { until != nil }

    /// The newest record the page read for `user`, at `now`.
    mutating func read(_ mark: SleepMark?, user: String, now: Int64) -> Bool {
        if self.user != user {
            self = NightFollower(user: user)
        }
        if let mark, mark.asleep(now: now), let sleptAt = mark.sleptAt {
            until = sleptAt + SleepMark.fresh
        } else {
            until = nil
        }
        return held
    }

    /// A press a notification passed on for `user`, at `now`: only the
    /// signed-in user's, and only newer than the last one taken (Apple may
    /// deliver one twice). Nil: nothing to do.
    mutating func told(_ press: SleepPress, user: String, now: Int64) -> Bool? {
        guard self.user == user, press.changedAt > newestTold else { return nil }
        newestTold = press.changedAt
        until =
            press.asleep && SleepMark.isFresh(press.at, now: now)
            ? press.at + SleepMark.fresh : nil
        return held
    }

    /// At `now`: whether a shield has run out. Nil: nothing to do.
    mutating func check(now: Int64) -> Bool? {
        guard let until, now >= until else { return nil }
        self.until = nil
        return false
    }

    /// Signed out for sure: nothing is followed or shielded.
    mutating func signOut() {
        self = NightFollower()
    }
}
