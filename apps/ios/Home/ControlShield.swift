import UIKit
import UserNotifications

/// Holds this device while the devices are held (docs/device-control.md
/// 4), in Screen Time's `control` store. Signed in, the device asks for
/// its push token and to show the notifications; signed out for sure, it
/// gives the token back, so a signed-out device is never held.
@MainActor
final class ControlShield {
    private let hold = ScreenTimeHold(name: "control")

    /// The hold read by the page, and whose it is (nil: signed out for sure).
    func apply(_ state: ControlState?, user: String?) {
        guard let state, let user else {
            hold.signOut()
            // The token no longer reaches this device, so the server forgets
            // it; it is asked again when someone signs in.
            UIApplication.shared.unregisterForRemoteNotifications()
            return
        }
        let wasSignedOut = hold.user == nil
        hold.read(state, user: user)
        if wasSignedOut { UIApplication.shared.registerForRemoteNotifications() }
        askNotifications()
    }

    /// The hold told by a notification, with the app in the background.
    func applyPushed(_ state: ControlState, user: String) {
        hold.told(state, user: user)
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
