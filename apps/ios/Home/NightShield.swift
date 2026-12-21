import Foundation

/// Shields this device for the night (docs/device-control.md 5): from
/// おやすみ to おはよう, pressed on any device, in Screen Time's `night`
/// store, the same way as the devices' hold. The page hands over the
/// newest sleep record while the app is open; a notification passes a
/// press on while it is closed.
@MainActor
final class NightShield {
    private let hold = ScreenTimeHold(name: "night")

    /// The newest record the page read, and whose it is (nil: signed out).
    func apply(_ mark: SleepMark?, user: String?, now: Date = Date()) {
        guard let user else {
            hold.signOut()
            return
        }
        let ms = Self.ms(now)
        // The records are the truth: what they say now wins over a
        // notification passed on before.
        hold.read(ControlState(controlled: mark?.asleep(now: ms) ?? false, changedAt: ms), user: user)
    }

    /// A press a notification passed on, with the app in the background.
    func applyPushed(_ press: SleepPress, user: String, now: Date = Date()) {
        let held = press.asleep && SleepMark.isFresh(press.at, now: Self.ms(now))
        hold.told(ControlState(controlled: held, changedAt: press.changedAt), user: user)
    }

    private static func ms(_ date: Date) -> Int64 {
        Int64((date.timeIntervalSince1970 * 1000).rounded())
    }
}
