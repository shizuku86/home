import Foundation

/// Shields this device for the night (docs/device-control.md 5): from
/// おやすみ to おはよう, pressed on any device, in Screen Time's `night`
/// store. The page hands over the newest sleep record while the app is
/// open; a notification passes a press on while it is closed. What to do
/// is `NightFollower`'s to decide.
@MainActor
final class NightShield {
    private let hold = ScreenTimeHold(name: "night")
    private let defaults = UserDefaults.standard
    private let key = "night.follower"

    /// Whether the device is shielded for the night now.
    var held: Bool { follower.held }

    /// Kept across launches: a notification may wake the app alone.
    private var follower: NightFollower {
        get {
            defaults.data(forKey: key)
                .flatMap { try? JSONDecoder().decode(NightFollower.self, from: $0) }
                ?? NightFollower()
        }
        set {
            defaults.set(try? JSONEncoder().encode(newValue), forKey: key)
        }
    }

    /// The newest record the page read, and whose it is (nil: signed out).
    func apply(_ mark: SleepMark?, user: String?, now: Date = Date()) {
        var next = follower
        guard let user else {
            next.signOut()
            follower = next
            hold.set(held: false)
            return
        }
        let held = next.read(mark, user: user, now: Self.ms(now))
        follower = next
        hold.set(held: held)
    }

    /// A press a notification passed on, with the app in the background.
    func applyPushed(_ press: SleepPress, user: String, now: Date = Date()) {
        var next = follower
        let held = next.told(press, user: user, now: Self.ms(now))
        follower = next
        if let held { hold.set(held: held) }
    }

    /// At launch and each time the app comes to the front: ends a shield
    /// that has run out.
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
