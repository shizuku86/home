import FamilyControls
import ManagedSettings
import UIKit
import UserNotifications

/// Holds this device with Screen Time (docs/device-control.md 4): while the
/// devices are held, every other app and website is shielded by iOS
/// itself. The permissions (Screen Time, and notifications to be told with
/// the app closed) are asked the first time it holds; refused, nothing is
/// shielded.
@MainActor
final class ControlShield {
    private let store = ManagedSettingsStore(named: .init("control"))
    private let defaults = UserDefaults.standard
    /// Whether the last hold read says held: a hold waiting for the
    /// permission shields only if it is still wanted when it comes.
    private var wanted = false
    private var asking = false

    /// Signed in on this device: a notification of the hold is followed
    /// only then, so a signed-out device is never held by one.
    private var following: Bool {
        get { defaults.bool(forKey: "control.following") }
        set { defaults.set(newValue, forKey: "control.following") }
    }

    /// The newest change followed: an older one arriving late is dropped.
    private var newest: Int64 {
        get { Int64(defaults.integer(forKey: "control.newest")) }
        set { defaults.set(Int(newValue), forKey: "control.newest") }
    }

    /// The hold read by the page (nil: signed out for sure).
    func apply(_ state: ControlState?) {
        guard let state else {
            following = false
            newest = 0
            // The token no longer reaches this device, so the server forgets
            // it; it is asked again when someone signs in.
            UIApplication.shared.unregisterForRemoteNotifications()
            set(held: false)
            return
        }
        if !following {
            following = true
            UIApplication.shared.registerForRemoteNotifications()
        }
        follow(state)
    }

    /// The hold told by a notification, with the app in the background.
    func applyPushed(_ state: ControlState) {
        guard following else { return }
        follow(state)
    }

    private func follow(_ state: ControlState) {
        guard state.changedAt >= newest else { return }
        newest = state.changedAt
        set(held: state.controlled)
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
            _ = try? await UNUserNotificationCenter.current()
                .requestAuthorization(options: [.alert, .sound])
            if wanted { shield() }
        }
    }

    private func shield() {
        store.shield.applicationCategories = .all()
        store.shield.webDomainCategories = .all()
    }
}
