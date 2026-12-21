import FamilyControls
import Foundation
import ManagedSettings

/// One reason to shield this device with Screen Time, in a store of its own
/// (`control`, `night`): every other app and website is shielded by iOS
/// itself while any store holds. Screen Time's permission is asked the
/// first time it holds; refused, nothing is shielded. Whether to hold is
/// the owner's to decide (`ControlShield`, `NightShield`).
@MainActor
final class ScreenTimeHold {
    private let store: ManagedSettingsStore
    /// Whether the last call says held: a hold waiting for the permission
    /// shields only if it is still wanted when it comes.
    private var wanted = false
    private var asking = false

    init(name: String) {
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

    private func shield() {
        store.shield.applicationCategories = .all()
        store.shield.webDomainCategories = .all()
    }
}
