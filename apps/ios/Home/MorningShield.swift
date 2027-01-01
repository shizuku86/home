import Foundation

/// Shields this device from おはよう until the morning routine is done
/// (docs/morning.md), and in the evening until おやすみ (docs/evening.md), in Screen Time's `morning` store. What to do is
/// `MorningFollower`'s to decide.
@MainActor
final class MorningShield {
    /// Apps only, every browser among them: websites are left alone, so the
    /// routine's videos play in this app's own pages.
    private let hold = ScreenTimeHold(name: "morning", websites: false)
    private let defaults = UserDefaults.standard
    private let key = "morning.follower"

    init() {
        // Refused until then, the evening's hours are registered at once.
        hold.approved = { [weak self] in
            guard let follower = self?.follower, follower.user != nil else { return }
            EveningSchedule.update(free: follower.free)
        }
    }

    /// Kept across launches: a notification may wake the app alone.
    private var follower: MorningFollower {
        get {
            defaults.data(forKey: key)
                .flatMap { try? JSONDecoder().decode(MorningFollower.self, from: $0) }
                ?? MorningFollower()
        }
        set {
            defaults.set(try? JSONEncoder().encode(newValue), forKey: key)
        }
    }

    /// What the page worked out (nil: signed out).
    func apply(_ state: MorningState?, now: Date = Date()) {
        var next = follower
        guard let state else {
            next.signOut()
            follower = next
            hold.set(held: false)
            EveningSchedule.stop()
            return
        }
        let held = next.read(state, now: Self.ms(now))
        follower = next
        hold.set(held: held)
        EveningSchedule.release()
        // Asked when the mornings are begun, not first thing in one.
        if state.from != nil { hold.askPermission() }
        EveningSchedule.update(free: state.free, now: now)
    }

    /// A press a notification passed on, with the app in the background.
    func applyPushed(_ press: SleepPress, user: String, now: Date = Date()) {
        var next = follower
        let held = next.told(press, user: user, now: Self.ms(now))
        follower = next
        if let held { hold.set(held: held) }
        // The night's shield, or the morning's, holds from here.
        if press.asleep || held == true { EveningSchedule.release() }
    }

    /// An hour of the evening a notification told of, with the app in the
    /// background.
    func applyEvening(until: Int64, user: String, now: Date = Date()) {
        var next = follower
        let held = next.toldEvening(until: until, user: user, now: Self.ms(now))
        follower = next
        if let held { hold.set(held: held) }
    }

    /// The same, told by the device itself: for whoever is signed in here.
    /// Whether it is shielded then, or need not be (not signed out, nor without Screen
    /// Time's permission).
    func coverEvening(until: Int64, now: Date) async -> Bool {
        guard let user = follower.user else { return false }
        if follower.isFree(now: Self.ms(now)) { return true }
        applyEvening(until: until, user: user, now: now)
        return await hold.settled()
    }

    /// Each time the app wakes or comes to the front: ends a shield that
    /// has run out.
    func check(now: Date = Date()) {
        var next = follower
        let held = next.check(now: Self.ms(now))
        follower = next
        if let held { hold.set(held: held) }
    }

    private static func ms(_ date: Date) -> Int64 {
        Int64((date.timeIntervalSince1970 * 1000).rounded())
    }
}
