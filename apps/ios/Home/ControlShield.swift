import FamilyControls
import ManagedSettings
import UIKit
import UserNotifications

/// Holds this device with Screen Time (docs/device-control.md 4): while the
/// devices are held, every other app and website is shielded by iOS
/// itself. Whose hold is followed is `ControlFollower`'s to decide. Screen
/// Time's permission is asked the first time it holds (refused, nothing is
/// shielded); the notifications', once signed in.
@MainActor
final class ControlShield {
    private let store = ManagedSettingsStore(named: .init("control"))
    private let defaults = UserDefaults.standard
    /// Whether the last hold taken says held: a hold waiting for the
    /// permission shields only if it is still wanted when it comes.
    private var wanted = false
    private var asking = false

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
            set(held: false)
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
        if case .set(let held) = step { set(held: held) }
    }

    private func set(held: Bool) {
        wanted = held
        guard held else {
            store.clearAllSettings()
            return
        }
        if AuthorizationCenter.shared.authorizationStatus == .approved {
            shield()
            return
        }
        guard !asking else { return }
        asking = true
        Task {
            defer { asking = false }
            do {
                try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
            } catch {
                return
            }
            if wanted { shield() }
        }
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

    private func shield() {
        store.shield.applicationCategories = .all()
        store.shield.webDomainCategories = .all()
    }
}
