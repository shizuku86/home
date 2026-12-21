import UIKit
import UserNotifications

/// Holds this device while the devices are held (docs/device-control.md
/// 4), in Screen Time's `control` store. Whose hold is followed is
/// `ControlFollower`'s to decide. Signed in, the device asks for its push
/// token and to show the notifications; signed out for sure, it gives the
/// token back, so a signed-out device is never held.
@MainActor
final class ControlShield {
    private let hold = ScreenTimeHold(name: "control")
    private let defaults = UserDefaults.standard

    /// Kept across launches: a notification may wake the app alone.
    private var follower: ControlFollower {
        get {
            ControlFollower(
                user: defaults.string(forKey: "control.user"),
                newest: Int64(defaults.integer(forKey: "control.newest")))
        }
        set {
            defaults.set(newValue.user, forKey: "control.user")
            defaults.set(Int(newValue.newest), forKey: "control.newest")
        }
    }

    /// The hold read by the page, and whose it is (nil: signed out for sure).
    func apply(_ state: ControlState?, user: String?) {
        var next = follower
        guard let state, let user else {
            next.signOut()
            follower = next
            // The token no longer reaches this device, so the server forgets
            // it; it is asked again when someone signs in.
            UIApplication.shared.unregisterForRemoteNotifications()
            hold.set(held: false)
            return
        }
        let wasSignedOut = next.user == nil
        let step = next.read(state, user: user)
        follower = next
        if wasSignedOut { UIApplication.shared.registerForRemoteNotifications() }
        askNotifications()
        run(step)
    }

    /// The hold told by a notification, with the app in the background.
    func applyPushed(_ state: ControlState, user: String) {
        var next = follower
        let step = next.told(state, user: user)
        follower = next
        run(step)
    }

    private func run(_ step: ControlFollower.Step) {
        if case .set(let held) = step { hold.set(held: held) }
    }

    /// Signed in: asks once to show the notifications of the hold (iOS
    /// lists the app in the Settings' notifications only after it asked).
    private func askNotifications() {
        Task {
            let center = UNUserNotificationCenter.current()
            guard await center.notificationSettings().authorizationStatus == .notDetermined
            else { return }
            _ = try? await center.requestAuthorization(options: [.alert, .sound])
        }
    }
}
