/// The morning as the page works it out (`morning_changed`,
/// docs/morning.md): times in ms, this device's clock.
struct MorningState: Decodable, Equatable {
    let user: String
    /// Shielded until then; nil while it is not.
    let until: Int64?
    /// Shielded for the evening (docs/evening.md), not the morning.
    var evening: Bool?
    /// An hour of the evening told before then shields nothing: what it
    /// asks is done already.
    var free: Int64?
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
/// the shield ends by itself 3 hours after it. The evening's hours, told
/// by a notification too, shield the device the same way until おやすみ
/// (docs/evening.md).
struct MorningFollower: Codable, Equatable {
    /// How long after おはよう a morning lets the device go (the page's
    /// `MORNING_LASTS`).
    static let lasts: Int64 = 3 * 60 * 60_000

    /// The user signed in on this device (nil: signed out).
    private(set) var user: String?
    /// While shielded, when the shield ends.
    private(set) var until: Int64?
    /// The shield is the evening's (nil or false: the morning's).
    private(set) var evening: Bool?
    /// An hour of the evening told before then shields nothing.
    private(set) var free: Int64?
    /// An おはよう from then on starts the next morning.
    private(set) var from: Int64?

    var held: Bool { until != nil }

    /// What the page worked out, at `now`.
    mutating func read(_ state: MorningState, now: Int64) -> Bool {
        user = state.user
        from = state.from
        free = state.free
        until = state.until.flatMap { $0 > now ? $0 : nil }
        evening = held && state.evening == true
        return held
    }

    /// A press a notification passed on for `user`, at `now`. Nil: nothing
    /// to do. Each morning starts once: the page says when the next is.
    mutating func told(_ press: SleepPress, user: String, now: Int64) -> Bool? {
        // おやすみ ends the evening: the night's own shield takes over.
        if self.user == user, press.asleep, held, evening == true {
            until = nil
            evening = false
            return held
        }
        guard
            self.user == user, !press.asleep, until == nil,
            let from, press.at >= from, press.at + Self.lasts > now
        else { return nil }
        self.from = nil
        until = press.at + Self.lasts
        return held
    }

    /// Whether the evening asks for nothing at `now`, as the page last said.
    func isFree(now: Int64) -> Bool { free.map { now < $0 } ?? false }

    /// An hour of the evening a notification told `user` of, at `now`: held
    /// until the page says it is done, or `until`. Nil: nothing to do.
    mutating func toldEvening(until end: Int64, user: String, now: Int64) -> Bool? {
        guard self.user == user, end > now, !isFree(now: now) else { return nil }
        until = end
        evening = true
        return held
    }

    /// At `now`: whether a shield has run out. Nil: nothing to do.
    mutating func check(now: Int64) -> Bool? {
        guard let until, now >= until else { return nil }
        self.until = nil
        evening = false
        return false
    }

    /// Signed out for sure: nothing is followed or shielded.
    mutating func signOut() {
        self = MorningFollower()
    }
}
