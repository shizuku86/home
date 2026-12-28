/// The morning as the page works it out (`morning_changed`,
/// docs/morning.md): times in ms, this device's clock.
struct MorningState: Decodable, Equatable {
    let user: String
    /// Shielded until then; nil while it is not.
    let until: Int64?
    /// An おはよう from then on starts a morning; nil while the mornings are
    /// not used.
    let from: Int64?

    static func read(_ value: Any?) -> MorningState? {
        decodeJSONValue(value)
    }
}

/// Whether this device is shielded for the morning, and until when: from
/// おはよう until the routine is done (docs/morning.md). Decides only;
/// `MorningShield` does it. What the page read is the truth; while the app
/// is closed, an おはよう pressed on another device starts the morning, and
/// the shield ends by itself 3 hours after it.
struct MorningFollower: Codable, Equatable {
    /// How long after おはよう a morning lets the device go (the page's
    /// `MORNING_LASTS`).
    static let lasts: Int64 = 3 * 60 * 60_000

    /// The user signed in on this device (nil: signed out).
    private(set) var user: String?
    /// While shielded, when the shield ends.
    private(set) var until: Int64?
    /// An おはよう from then on starts the next morning.
    private(set) var from: Int64?

    var held: Bool { until != nil }

    /// What the page worked out, at `now`.
    mutating func read(_ state: MorningState, now: Int64) -> Bool {
        user = state.user
        from = state.from
        until = state.until.flatMap { $0 > now ? $0 : nil }
        return held
    }

    /// A press a notification passed on for `user`, at `now`. Nil: nothing
    /// to do. Each morning starts once: the page says when the next is.
    mutating func told(_ press: SleepPress, user: String, now: Int64) -> Bool? {
        guard
            self.user == user, !press.asleep, until == nil,
            let from, press.at >= from, press.at + Self.lasts > now
        else { return nil }
        self.from = nil
        until = press.at + Self.lasts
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
        self = MorningFollower()
    }
}
