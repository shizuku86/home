import FamilyControls
import Foundation
import ManagedSettings

/// One reason to shield this device with Screen Time, in a store of its own
/// (`control`, `night`, `morning`): every other app and website is shielded by iOS
/// itself while any store holds. Screen Time's permission is asked the
/// first time it holds; refused, nothing is shielded. Whether to hold is
/// the owner's to decide (`ControlShield`, `NightShield`,
/// `MorningShield`).
@MainActor
final class ScreenTimeHold {
    private let store: ManagedSettingsStore
    /// Whether the last call says held: a hold waiting for the permission
    /// shields only if it is still wanted when it comes.
    private var wanted = false
    private var asking: Task<Void, Never>?
    /// Whether websites are shielded besides the apps.
    private let websites: Bool

    init(name: String, websites: Bool = true) {
        self.websites = websites
        store = ManagedSettingsStore(named: .init(name))
    }

    func set(held: Bool) {
        wanted = held
        guard held else {
            store.clearAllSettings()
            return
        }
        if AuthorizationCenter.shared.authorizationStatus == .approved {
            shield()
            return
        }
        ask()
    }

    /// Asks for Screen Time's permission before it is needed, unless it was
    /// answered already.
    func askPermission() {
        if AuthorizationCenter.shared.authorizationStatus == .notDetermined { ask() }
    }

    /// Waits for a permission being asked: iOS may stop an app it started
    /// in the background as soon as it says it is done.
    func settled() async {
        await asking?.value
    }

    private func ask() {
        guard asking == nil else { return }
        asking = Task {
            defer { asking = nil }
            do {
                try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
            } catch {
                return
            }
            if wanted { shield() }
        }
    }

    private func shield() {
        store.shield.applicationCategories = .all()
        if websites { store.shield.webDomainCategories = .all() }
    }
}
